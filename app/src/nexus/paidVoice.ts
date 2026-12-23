/**
 * Nexus's paid voice (D-091). The Worker returns each line as audio; anything
 * that goes wrong (no key, no credits, offline, slow) returns false, and
 * `speak` carries on with the browser's free voice.
 */
import { MAX_LINE } from "../../../shared/src/nexus/voice";

/** How long Nexus waits for a line before using the free voice. */
export const PATIENCE_MS = 3000;
const STEP_S = 0.04;

let pausedUntil = 0;
let problem = "";
/** Why the last line used the free voice, for Settings. Empty when the paid voice is working. */
export const paidVoiceProblem = () => problem;
/** Forget an earlier refusal, so the next line tries again. */
export function retryPaidVoice() { pausedUntil = 0; problem = ""; }

function pause(ms: number, why: string) {
  pausedUntil = Date.now() + ms;
  problem = why;
}

/** How long to stay on the free voice after a refusal. */
export function pauseFor(status: number, resetsAt: number | null, now: number): number {
  if (status === 402) return resetsAt && resetsAt > now ? Math.min(resetsAt - now, 6 * 3_600_000) : 3_600_000;
  return status === 502 || status === 500 ? 60_000 : 10 * 60_000;
}

/** Lines asked for but not yet spoken, so the next sentence is ready when this one ends. */
const ready = new Map<string, Promise<ArrayBuffer | null>>();

async function load(text: string): Promise<ArrayBuffer | null> {
  try {
    const res = await fetch("/api/nexus/voice", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
    if (res.ok && res.headers.get("content-type")?.startsWith("audio/")) return await res.arrayBuffer();
    const data = (await res.json().catch(() => ({}))) as { error?: string; resetsAt?: number | null };
    // A line it can't take (400) says nothing about the next one.
    if (res.status !== 400) pause(pauseFor(res.status, data.resetsAt ?? null, Date.now()), data.error ?? "The voice service isn't available.");
  } catch {
    pause(60_000, "The voice service couldn't be reached.");
  }
  return null;
}

/** Starts fetching a line that will be spoken soon. */
export function preparePaid(text: string): void {
  const line = text.trim();
  if (!line || line.length > MAX_LINE || Date.now() < pausedUntil || ready.has(line)) return;
  if (ready.size >= 8) ready.delete(ready.keys().next().value!); // left over from a reply that was stopped
  ready.set(line, load(line));
}

/* ---------- playing ---------- */

let player: HTMLAudioElement | null = null;
let unlocked = false;
let stopCurrent: (() => void) | null = null;
let levels: number[] | null = null;

const SILENCE = "data:audio/wav;base64,UklGRjQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YRAAAACAgICAgICAgICAgICAgICA";

/** iPhones only play sound that a tap started. Playing a moment of silence in the tap lets later lines through. */
export function unlockPaid(): void {
  if (unlocked || Date.now() < pausedUntil || typeof Audio === "undefined") return;
  if (!/iPhone|iPad|iPod/.test(navigator.userAgent) || !navigator.userActivation?.isActive) return;
  player ??= new Audio();
  player.src = SILENCE;
  unlocked = true;
  player.play().catch(() => { unlocked = false; });
}

/** Loudness from 0 to 1, every 40 ms, so the core moves with the real voice. */
export function loudness(samples: Float32Array, rate: number): number[] {
  const step = Math.max(1, Math.round(rate * STEP_S));
  const out: number[] = [];
  for (let i = 0; i < samples.length; i += step) {
    let sum = 0;
    const end = Math.min(samples.length, i + step);
    for (let j = i; j < end; j++) sum += samples[j]! ** 2;
    out.push(Math.sqrt(sum / (end - i)));
  }
  const top = Math.max(...out, 0.01);
  return out.map((v) => v / top);
}

/** The paid voice's glow level now, or null when it isn't speaking. */
export function paidLevel(): number | null {
  if (!stopCurrent || !player) return null;
  if (!levels) return 0.4;
  return levels[Math.floor(player.currentTime / STEP_S)] ?? 0;
}

export const stopPaid = () => stopCurrent?.();

/** Speaks a line. False means nothing was heard and the free voice should say it. `wanted` turns false if Nexus was stopped. */
export async function playPaid(text: string, rate: number, wanted: () => boolean, onStart?: () => void): Promise<boolean> {
  const line = text.trim();
  if (typeof Audio === "undefined" || !line || line.length > MAX_LINE) return false;
  preparePaid(line);
  const loading = ready.get(line);
  ready.delete(line);
  // Once a line has failed, the rest of the reply stays in the free voice rather than swapping back and forth.
  if (!loading || Date.now() < pausedUntil) return false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const audio = await Promise.race([loading, new Promise<"slow">((resolve) => { timer = setTimeout(() => resolve("slow"), PATIENCE_MS); })]);
  clearTimeout(timer);
  if (audio === "slow") pause(60_000, "The voice service was too slow.");
  if (!wanted()) return true;
  if (!audio || audio === "slow") return false;

  const el = (player ??= new Audio());
  const url = URL.createObjectURL(new Blob([audio], { type: "audio/mpeg" }));
  el.src = url;
  el.preservesPitch = true;
  el.defaultPlaybackRate = el.playbackRate = rate;
  levels = null;
  if (typeof OfflineAudioContext !== "undefined") {
    void new OfflineAudioContext(1, 1, 22_050).decodeAudioData(audio)
      .then((b) => { if (el.src === url) levels = loudness(b.getChannelData(0), b.sampleRate); })
      .catch(() => undefined); // the steady glow is fine
  }
  let heard = false;
  await new Promise<void>((resolve) => {
    const finish = () => {
      if (stopCurrent !== finish) return;
      stopCurrent = null;
      el.onended = el.onerror = null;
      el.pause();
      resolve();
    };
    stopCurrent = finish;
    el.onended = finish;
    el.onerror = finish;
    el.play().then(() => {
      if (stopCurrent !== finish) return;
      heard = true;
      problem = "";
      onStart?.();
    }, finish);
  });
  URL.revokeObjectURL(url);
  // Blocked or unplayable: let the free voice try, unless Nexus was stopped.
  return heard || !wanted();
}
