/**
 * Tap-to-talk for Nexus (D-057), using the browser's own speech services:
 * free, and nothing extra to install or pay for.
 *
 * - Listening uses the Web Speech API's SpeechRecognition. Where the browser
 *   offers on-device recognition (processLocally, in recent Chrome and Edge),
 *   it is asked for, so the audio stays on the device. Elsewhere the browser
 *   may send the audio to its own maker to transcribe (Google in Chrome,
 *   Apple in Safari on iPhone); `listenPrivacy()` says which, so the screen
 *   can tell Dan. Entelechy itself never receives or keeps audio.
 * - Speaking uses Nexus's paid voice through the Worker (D-091), and falls
 *   back to the browser's own speechSynthesis, which is free.
 *
 * Only what Dan said, as text, goes on to Nexus.
 */
import { splitWake, WAKE_WINDOW_MS } from "../../../shared/src/nexus/wake";
import { paidLevel, playPaid, preparePaid, stopPaid, unlockPaid } from "./paidVoice";

/** The parts of SpeechRecognition used here (not yet in TypeScript's DOM types). */
interface Recognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  processLocally?: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}
interface RecognitionClass {
  new (): Recognition;
  available?: (o: { langs: string[]; processLocally: boolean }) => Promise<"available" | "downloadable" | "downloading" | "unavailable">;
  install?: (o: { langs: string[]; processLocally: boolean }) => Promise<boolean>;
}

const LANG = "en-GB";

function recognitionClass(): RecognitionClass | null {
  const w = globalThis as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Which browser this is, as far as speech goes. Brave, Opera and Vivaldi are
 * built on Chrome and show the same SpeechRecognition, but they have no access
 * to Google's speech service, so online listening always fails there with a
 * "network" error. Brave also never finishes the on-device download.
 */
export type SpeechBrowser = "chrome" | "edge" | "brave" | "opera" | "vivaldi" | "safari" | "firefox" | "other";

export function speechBrowser(ua: string, isBrave = false): SpeechBrowser {
  if (isBrave) return "brave";
  if (/\bOPR\/|Opera/.test(ua)) return "opera";
  if (/Vivaldi/.test(ua)) return "vivaldi";
  if (/\bEdg(?:e|A|iOS)?\//.test(ua)) return "edge";
  if (/Firefox\/|FxiOS/.test(ua)) return "firefox";
  if (/Chrome\/|CriOS/.test(ua)) return "chrome";
  if (/Safari\//.test(ua)) return "safari";
  return "other";
}

function thisBrowser(): SpeechBrowser {
  const n = (globalThis as { navigator?: Navigator & { brave?: unknown } }).navigator;
  return n ? speechBrowser(n.userAgent ?? "", !!n.brave) : "other";
}

const NAMES: Partial<Record<SpeechBrowser, string>> = { brave: "Brave", opera: "Opera", vivaldi: "Vivaldi" };

/** Words for a "network" error, naming the cause where the browser is known to block speech. */
export function networkMessage(browser: SpeechBrowser): string {
  const name = NAMES[browser];
  if (name) return `${name} blocks the speech service Nexus listens with. Open Entelechy in Chrome or Edge to talk to Nexus, or type here.`;
  return "Your browser's speech service couldn't be reached. Check your connection and try again, or type here.";
}

/** True if this browser can listen at all. */
export const canListen = () => recognitionClass() !== null;
/** True if this browser can speak. */
export const canSpeak = () => typeof speechSynthesis !== "undefined";

export type ListenPrivacy = "on-device" | "can-download" | "browser-service" | "none";

/**
 * Where speech is turned into text: on this device, on this device after a
 * one-off download (`prepareOnDevice`), by the browser maker's service, or
 * not at all.
 */
export async function listenPrivacy(): Promise<ListenPrivacy> {
  const R = recognitionClass();
  if (!R) return "none";
  if (!R.available) return "browser-service";
  // Brave reports the on-device model as downloadable but never installs it.
  if (thisBrowser() === "brave") return "browser-service";
  try {
    const a = await R.available({ langs: [LANG], processLocally: true });
    if (a === "available") return "on-device";
    if (a === "downloadable" || a === "downloading") return "can-download";
  } catch { /* fall through */ }
  return "browser-service";
}

let installing: Promise<boolean> | null = null;

/**
 * Downloads the on-device speech model where the browser offers one. Needs a
 * tap (a user gesture). Gives up after three minutes so a stuck download
 * doesn't hang the screen; calling it again while one is running joins it.
 */
export function prepareOnDevice(): Promise<boolean> {
  const R = recognitionClass();
  if (!R?.install || thisBrowser() === "brave") return Promise.resolve(false);
  installing ??= Promise.race([
    R.install({ langs: [LANG], processLocally: true }).catch(() => false),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 180_000)),
  ]).finally(() => { installing = null; });
  return installing;
}

export interface Listening {
  /** Stop listening and keep what was heard so far. */
  stop(): void;
  /** Stop and throw away what was heard. */
  cancel(): void;
  /** What Dan said, once he stops talking (or `stop` is called). Empty if nothing was heard. */
  result: Promise<string>;
}

export class ListenError extends Error {}

/** Words for the browser's error codes. */
const LISTEN_ERRORS: Record<string, string> = {
  "not-allowed": "Microphone access is blocked. Allow it for Entelechy in the browser's settings.",
  "service-not-allowed": "Speech recognition is turned off on this device. On iPhone, Siri & Dictation must be on.",
  "audio-capture": "No microphone was found.",
  "language-not-supported": "British English speech isn't available on this browser.",
};

/** With no new word for this long, what was heard is taken as finished, even if the browser never says so. */
const SETTLED_MS = 1500;
/** Short answers that are complete as they stand don't need that wait. "No" does, because "no, make it five" is common. */
const QUICK_MS = 500;
const QUICK = /^(?:yes|yeah|yep|yup|confirm|undo(?: that| it)?|stop|never ?mind|thats all|thats it|thanks|thank you)(?: sir| nexus)?$/;
export const settleMs = (heard: string) => (QUICK.test(heard.toLowerCase().replace(/[’'.,!?]/g, "").trim()) ? QUICK_MS : SETTLED_MS);

/**
 * True if what was heard is only Nexus's own voice coming back through the
 * speakers: three or more words in a row from the line it has just spoken, or
 * a longer stretch with nearly every word from it, since some get misheard.
 */
export function isEcho(heard: string, spoken: string): boolean {
  const plain = (s: string) => s.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const h = plain(heard);
  const words = h.split(" ");
  if (words.length < 3) return false;
  if (` ${plain(spoken)} `.includes(` ${h} `)) return true;
  const said = new Set(plain(spoken).split(" "));
  return words.length >= 5 && words.filter((w) => said.has(w)).length / words.length >= 0.8;
}

/**
 * Starts listening. Call from a tap: browsers only allow the microphone after a user gesture.
 * `keepOpen` holds one microphone session open for that many milliseconds instead of
 * ending at the first silence, the way "Hey Nexus" listens.
 */
export function listen(opts: { onHeard?: (soFar: string) => void; onDevice?: boolean; privacy?: ListenPrivacy; keepOpen?: number } = {}): Listening {
  const R = recognitionClass();
  // While this tap still counts as a gesture, start the one-off on-device
  // download, so later taps (and "Hey Nexus") work without the online service.
  if (opts.privacy === "can-download") void prepareOnDevice();
  if (!R) return { stop() {}, cancel() {}, result: Promise.reject(new ListenError("This browser can't listen. Type to Nexus instead.")) };
  const rec = new R();
  rec.lang = LANG;
  rec.interimResults = true;
  // iPhones never reliably end a continuous session, so they keep to one phrase at a time.
  const iphone = /iPhone|iPad|iPod/.test(globalThis.navigator?.userAgent ?? "");
  rec.continuous = !!opts.keepOpen && !iphone;
  rec.maxAlternatives = 1;
  if (opts.onDevice !== false && "processLocally" in rec) rec.processLocally = true;

  let finalText = "";
  let interim = "";
  let cancelled = false;
  let settle: ReturnType<typeof setTimeout> | undefined;
  let closing: ReturnType<typeof setTimeout> | undefined;
  const result = new Promise<string>((resolve, reject) => {
    const heard = () => (finalText + interim).trim();
    /** Take what was heard. Desktop doesn't wait for the microphone to close; iPhones do, or the reply comes out quietly. */
    const take = () => {
      if (cancelled) return;
      if (!iphone) resolve(heard());
      try { rec.stop(); } catch { /* already stopping */ }
    };
    if (opts.keepOpen) closing = setTimeout(take, opts.keepOpen);
    rec.onresult = (e) => {
      interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!;
        if (r.isFinal) finalText += r[0]!.transcript;
        else interim += r[0]!.transcript;
      }
      opts.onHeard?.(heard());
      clearTimeout(settle);
      clearTimeout(closing);
      if (!heard()) return;
      // Desktop browsers take a moment to close the microphone after the last word is settled; don't wait for it.
      if (!iphone && finalText.trim() && !interim && e.results[e.results.length - 1]?.isFinal) take();
      else settle = setTimeout(take, settleMs(heard()));
    };
    rec.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return; // onend resolves with what there is
      if (e.error === "network") {
        const msg = networkMessage(thisBrowser());
        reject(new ListenError(opts.privacy === "can-download" && installing
          ? `${msg} On-device speech is downloading now; tap the mic again in a minute or two.`
          : msg));
        return;
      }
      reject(new ListenError(LISTEN_ERRORS[e.error] ?? `Listening stopped (${e.error}).`));
    };
    rec.onend = () => { clearTimeout(settle); clearTimeout(closing); resolve(cancelled ? "" : heard()); };
  });
  rec.start();
  return {
    stop: () => rec.stop(),
    cancel: () => { cancelled = true; clearTimeout(settle); clearTimeout(closing); rec.abort(); },
    result,
  };
}

/* ---------- Nexus's voice ---------- */

/**
 * Nexus should sound like a calm, crisp British butler. These are the free
 * British male voices browsers ship, best first. Edge's online "Natural"
 * voices are neural and sound far better than the older offline ones, cost
 * nothing, and send word events (so the glow still follows the voice).
 */
export const BUTLER_VOICES: RegExp[] = [
  /\bRyan\b.*Natural/i,         // Edge: Microsoft Ryan Online (Natural), en-GB
  /\bThomas\b.*Natural/i,       // Edge: Microsoft Thomas Online (Natural), en-GB
  /\bOllie\b.*Natural/i,        // Edge: Microsoft Ollie Multilingual Online (Natural), en-GB
  /Google UK English Male/i,    // Chrome
  /\bDaniel\b/i,                // Apple (Mac, iPhone)
  /\bArthur\b/i,                // Apple
  /\bGeorge\b/i,                // Windows offline
];

/** The parts of SpeechSynthesisVoice that choosing one needs (so tests can pass plain objects). */
export type VoiceInfo = Pick<SpeechSynthesisVoice, "name" | "lang" | "localService">;

const isGb = (v: VoiceInfo) => v.lang.replace("_", "-").toLowerCase() === "en-gb";

/**
 * Picks Nexus's voice: the one Dan chose in Settings if it is on this device,
 * else the best British butler voice, else any good British voice, else any
 * English one. Pure, for tests.
 */
export function pickVoice<V extends VoiceInfo>(voices: readonly V[], chosen?: string): V | null {
  if (chosen) {
    const v = voices.find((x) => x.name === chosen);
    if (v) return v;
  }
  for (const re of BUTLER_VOICES) {
    const v = voices.find((x) => re.test(x.name) && (isGb(x) || /UK English/i.test(x.name)));
    if (v) return v;
  }
  const gb = voices.filter(isGb);
  const pool = gb.length ? gb : voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  return pool.find((v) => /premium|enhanced|natural|neural/i.test(v.name)) ?? pool.find((v) => v.localService) ?? pool[0] ?? null;
}

/** English voices for the Settings picker, British first. */
export function voiceChoices<V extends VoiceInfo>(voices: readonly V[]): V[] {
  const rank = (v: V) => (isGb(v) ? 0 : 1);
  return voices.filter((v) => v.lang.toLowerCase().startsWith("en")).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** Speaking speed: brisk by default (Dan found 1.0 slow). */
export const DEFAULT_RATE = 1.2;
export const MIN_RATE = 0.8;
export const MAX_RATE = 1.8;

/** Dan's voice settings (kept in the meta table as "nexus.voice"; loaded by the screen). */
export interface VoicePrefs {
  name?: string;
  rate?: number;
  /** Always use the browser's free voice, never the paid one (D-091). */
  free?: boolean;
}
let prefs: VoicePrefs = {};
export const VOICE_KEY = "nexus.voice";
export function setVoicePrefs(p: VoicePrefs | undefined) { prefs = { ...(p ?? {}) }; }
export const voicePrefs = (): VoicePrefs => prefs;
export const clampRate = (r: number | undefined) => Math.min(MAX_RATE, Math.max(MIN_RATE, Number.isFinite(r) ? r! : DEFAULT_RATE));

/**
 * The device's voices. Edge and Chrome fill the list a moment after load,
 * so wait briefly (at most half a second) for it the first time.
 */
export function loadVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!canSpeak()) return Promise.resolve([]);
  const now = speechSynthesis.getVoices();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => { speechSynthesis.removeEventListener("voiceschanged", done); clearTimeout(t); resolve(speechSynthesis.getVoices()); };
    const t = setTimeout(done, 500);
    speechSynthesis.addEventListener("voiceschanged", done);
  });
}

/** Hooks into the spoken reply, so the screen can move with the voice. */
export interface SpeakEvents {
  /** The voice started. */
  onStart?: () => void;
  /** A word started: `upTo` is how many characters of the text have been reached. */
  onWord?: (upTo: number) => void;
  /** The voice finished, failed or was cut off. */
  onEnd?: () => void;
}

/**
 * Where the voice is now, for the glow. Browsers don't hand over the spoken
 * audio, so the level comes from speechSynthesis's own events: each word
 * boundary is a beat. Some voices (Chrome's online Google voices) send no
 * word events; then `words` stays 0 and `speechLevel` falls back to a gentle
 * pulse so the glow never sits still while Nexus talks.
 */
const voiceState = { since: 0, lastWord: 0, words: 0 };

/**
 * Glow level 0–1 at time `now` (ms, performance.now clock). Pure, for tests:
 * a word lifts it to 1 and it eases off over about a fifth of a second.
 */
export function speechLevel(now: number, s: { since: number; lastWord: number; words: number } = voiceState): number {
  if (!s.since) return 0;
  if (!s.words) return now - s.since < 350 ? 0 : 0.45 + 0.2 * Math.sin(now * 0.019) + 0.15 * Math.sin(now * 0.031);
  const gap = Math.max(0, now - s.lastWord);
  return 0.25 + 0.75 * Math.exp(-gap / 180);
}

/** The current glow level of Nexus's voice (0 when silent). */
export const voiceLevel = () => paidLevel() ?? speechLevel(performance.now());

/** Counts lines started or stopped, so a line still loading knows it is no longer wanted. */
let turn = 0;
let line = "";
let last = { line: "", at: 0 };
/** What Nexus said in the last few seconds: the browser can take that long to report hearing it. */
const ECHO_MS = 3000;
export const recentLine = () => line || (Date.now() - last.at < ECHO_MS ? last.line : "");
/** What Nexus is saying now, or "" when it is silent. */
export const speakingLine = () => line;

/** Gets a line ready that will be spoken next, so there is no gap before it. */
export function prepareSpeech(text: string) { if (canSpeak() && !prefs.free) preparePaid(text); }
/** Call from a tap that leads to Nexus speaking (iPhones block sound otherwise). */
export function unlockSpeech() { if (canSpeak() && !prefs.free) unlockPaid(); }

/** Reads Nexus's reply aloud. Resolves when it finishes (or straight away if speech is unavailable). */
export async function speak(text: string, opts: { rate?: number; voice?: string } & SpeakEvents = {}): Promise<void> {
  if (!canSpeak() || !text.trim()) return;
  stopSpeaking();
  const mine = turn;
  const wanted = () => mine === turn;
  line = text;
  const quiet = () => { if (wanted()) hush(); opts.onEnd?.(); };
  if (!prefs.free) {
    unlockPaid();
    if (await playPaid(text, clampRate(opts.rate ?? prefs.rate), wanted, opts.onStart)) return quiet();
  }
  const v = pickVoice(await loadVoices(), opts.voice ?? prefs.name);
  if (!wanted()) return quiet();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    if (v) u.voice = v;
    u.lang = v?.lang ?? LANG;
    u.rate = clampRate(opts.rate ?? prefs.rate);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      voiceState.since = voiceState.lastWord = voiceState.words = 0;
      quiet();
      resolve();
    };
    u.onstart = () => {
      voiceState.since = performance.now();
      voiceState.lastWord = voiceState.words = 0;
      opts.onStart?.();
    };
    u.onboundary = (e) => {
      if (e.name && e.name !== "word") return;
      voiceState.lastWord = performance.now();
      voiceState.words++;
      opts.onWord?.(Math.min(text.length, e.charIndex + (e.charLength || 1)));
    };
    u.onend = finish;
    u.onerror = finish;
    speechSynthesis.speak(u);
  });
}

function hush() {
  if (line) last = { line, at: Date.now() };
  line = "";
}
export function stopSpeaking() {
  turn++;
  hush();
  stopPaid();
  if (canSpeak()) speechSynthesis.cancel();
}

/* ---------- "Hey Nexus" ---------- */

/** "Stop", said on its own while Nexus is talking. */
export const isStop = (heard: string) =>
  /^(?:(?:hey |yo )?nexus )?(?:stop|stop it|stop talking|be quiet|quiet|enough|thats enough|hold on|wait)(?: nexus| sir| please)?$/.test(heard.toLowerCase().replace(/[’'.,!?]/g, "").trim());

export interface WakeListener {
  /**
   * Takes the next thing Dan says as meant for Nexus, with no "Hey Nexus", for this many milliseconds.
   * The microphone is already open, so nothing is missed while it changes hands. False if it isn't listening.
   */
  hear(ms: number): boolean;
  stop(): void;
}

export interface WakeOptions {
  /** Dan said "Hey Nexus": open the Nexus panel. */
  onWake: () => void;
  /** What he said after it (in the same breath, or within 8 seconds). */
  onCommand: (said: string) => void;
  /** Shown while he is talking after the wake phrase. */
  onHeard?: (soFar: string) => void;
  onError?: (message: string) => void;
  /** While this gives the line Nexus is speaking, "stop" on its own calls `onStop`, and Nexus's own voice is ignored. */
  speaking?: () => string;
  /** What Nexus has just said, which may still be coming back through the microphone. */
  recent?: () => string;
  onStop?: () => void;
  /**
   * Listening all the time is only switched on where speech stays on the
   * device (D-057). Pass true to allow the browser's online service too; the
   * screen must tell Dan that the browser's maker then hears everything said
   * near the device while Entelechy is open.
   */
  allowOnline?: boolean;
}

const hidden = () => document.visibilityState !== "visible";
/** Whether to go on listening behind other windows: a computer, not a phone or tablet. */
const BEHIND = typeof matchMedia === "function" && matchMedia("(hover: hover) and (pointer: fine)").matches;

/**
 * Listens for "Hey Nexus" while Entelechy is open. On the PC it keeps on behind
 * other windows for as long as the browser lets it (D-097); a phone stops the
 * microphone in the background, so there it waits for the app. It restarts
 * itself whenever the browser ends a listening session. Start it from a tap.
 */
export async function listenForWakeWord(opts: WakeOptions): Promise<WakeListener | null> {
  const R = recognitionClass();
  if (!R) {
    opts.onError?.("This browser can't listen.");
    return null;
  }
  const privacy = await listenPrivacy();
  if (privacy !== "on-device" && !opts.allowOnline) {
    opts.onError?.(privacy === "can-download"
      ? "Download on-device speech first, so listening for \"Hey Nexus\" stays on this device."
      : "This browser can only listen through its maker's online service, so \"Hey Nexus\" stays off. Tap the mic instead.");
    return null;
  }
  let stopped = false;
  let awakeUntil = 0;
  let rec: Recognition | null = null;
  let failures = 0;
  let running = false;
  let settle: ReturnType<typeof setTimeout> | undefined;

  // One window listens at a time, or two open copies would each do what Dan says. The one in front takes over.
  const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
  let mine = !locks;
  let queued = false;
  let release = () => {};
  const claim = (steal: boolean) => {
    if (!locks || mine) return begin();
    if (stopped || (queued && !steal)) return;
    if (!steal) queued = true;
    void locks.request("nexus.ear", steal ? { steal } : {}, () => {
      if (!steal) queued = false;
      if (stopped) return;
      mine = true;
      begin();
      return new Promise<void>((done) => { release = done; });
    }).catch(() => undefined).then(() => {
      if (stopped || !mine) return;
      // Another window took over: wait for it to finish.
      mine = false;
      rec?.abort();
      claim(false);
    });
  };

  const begin = () => {
    if (stopped || running || !mine || (hidden() && !BEHIND)) return;
    running = true;
    const r = new R();
    rec = r;
    r.lang = LANG;
    r.continuous = true;
    r.interimResults = true;
    if (privacy === "on-device" && "processLocally" in r) r.processLocally = true;
    /** Results before this one have been acted on, even if the browser goes on revising them. */
    let taken = 0;
    const take = (i: number, command: string) => {
      clearTimeout(settle);
      taken = i + 1;
      awakeUntil = 0;
      opts.onCommand(command);
    };
    r.onresult = (e) => {
      if (stopped) return;
      failures = 0;
      clearTimeout(settle);
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (i < taken) continue;
        const res = e.results[i]!;
        const text = res[0]!.transcript;
        const wake = splitWake(text);
        const awake = Date.now() < awakeUntil;
        if (isEcho(text, opts.recent?.() ?? "")) continue;
        if (opts.speaking?.() && isStop(text)) { taken = i + 1; opts.onStop?.(); continue; }
        if (!res.isFinal) {
          if (wake.woke && !awake) { awakeUntil = Date.now() + WAKE_WINDOW_MS; opts.onWake(); }
          const soFar = wake.woke ? wake.command : text.trim();
          if (wake.woke || awake) opts.onHeard?.(soFar);
          if ((wake.woke || awake) && soFar) {
            // Never cut off mid-sentence, and don't wait on a browser that is slow to call the words final.
            awakeUntil = Math.max(awakeUntil, Date.now() + SETTLED_MS * 2);
            settle = setTimeout(() => { if (!stopped) take(i, soFar); }, settleMs(soFar));
          }
          continue;
        }
        if (wake.woke) {
          if (!awake) opts.onWake();
          if (wake.command) take(i, wake.command);
          else awakeUntil = Date.now() + WAKE_WINDOW_MS;
        } else if (awake && text.trim()) {
          take(i, text.trim());
        }
      }
    };
    r.onerror = (e) => {
      // Refused only because Entelechy is behind another window: wait until it is back in front.
      if (hidden()) { failures++; return; }
      if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") {
        stopped = true;
        opts.onError?.(LISTEN_ERRORS[e.error] ?? e.error);
      } else if (e.error === "network" && ++failures >= 3) {
        // Don't retry silently for ever if the speech service can't be reached.
        stopped = true;
        opts.onError?.(networkMessage(thisBrowser()));
      } else if (e.error !== "no-speech" && e.error !== "aborted" && e.error !== "network") failures++;
    };
    // Browsers end continuous listening now and then; start again, backing off if it keeps failing.
    r.onend = () => { running = false; if (!stopped) setTimeout(begin, Math.min(30_000, 300 * 2 ** failures)); };
    try { r.start(); } catch { running = false; failures++; setTimeout(begin, 1000); }
  };
  // Coming back to the app starts listening again (the browser stops it in the background).
  const onVisible = () => { if (hidden()) return begin(); failures = 0; claim(true); };
  document.addEventListener("visibilitychange", onVisible);
  claim(!hidden());
  return {
    hear(ms) {
      if (stopped) return false;
      awakeUntil = Date.now() + ms;
      return true;
    },
    stop() {
      stopped = true;
      clearTimeout(settle);
      release();
      document.removeEventListener("visibilitychange", onVisible);
      rec?.abort();
    },
  };
}
