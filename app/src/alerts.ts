/**
 * The focus timer's alerts (D-075): a chime and a notification when a planned
 * session, a Pomodoro round or its break ends.
 *
 * While the app is running, it rings by itself. A locked iPhone or a sleeping
 * window runs no code, so the server is also told the time and sends a push,
 * which the service worker (public/sw.js) turns into the same notification.
 * Only the device running the timer is alerted.
 */
import { liveQuery, type Subscription } from "dexie";
import { plannedEnd } from "../../shared/src/timer";
import { loadActivities } from "./db/chronos";
import { loadSessions, type SessionView } from "./db/timer";
import { deviceId, getMeta } from "./db/write";
import { prepare } from "./idle";
import { db } from "./state";
import { BREAK_MIN, ROUND, type Round } from "./ui/rounds";

export interface Alert { at: number; title: string; body: string }

/** The alerts still to come. `name` is the activity's name, if it has one. */
export function alertsAhead(session: SessionView | null, round: Round | null, name: string | undefined, now: number): Alert[] {
  const breakOver = (at: number): Alert => ({ at, title: "Break over", body: "Ready for another round?" });
  const of = name ? ` of ${name}` : "";
  const list: Alert[] = [];
  if (session?.plannedMin) {
    const end = plannedEnd(session.events, session.plannedMin);
    if (end !== null && round?.id === session.id) {
      list.push({ at: end, title: "Round complete", body: `${session.plannedMin} minutes${of} done. Take ${BREAK_MIN} minutes.` });
      list.push(breakOver(end + BREAK_MIN * 60_000));
    } else if (end !== null) {
      list.push({ at: end, title: "Time’s up", body: `${session.plannedMin} minute${session.plannedMin === 1 ? "" : "s"}${of} done. The timer runs on until you finish.` });
    }
  } else if (!session && round?.restUntil) list.push(breakOver(round.restUntil));
  return list.filter((a) => a.at > now);
}

// ---- Settings, kept per device ----

const SOUND = "entelechy.alert.sound";
const NOTIFY = "entelechy.alert.notify";
const read = (key: string) => { try { return localStorage.getItem(key) !== "off"; } catch { return true; } };
const save = (key: string, on: boolean) => { try { localStorage.setItem(key, on ? "on" : "off"); } catch { /* keep for this visit */ } };

export type NotifyState = "on" | "off" | "blocked" | "unsupported";
export interface AlertSettings { sound: boolean; notify: NotifyState }

let sound = read(SOUND);
let wanted = read(NOTIFY);
function notifyState(): NotifyState {
  if (!("Notification" in window)) return "unsupported"; // an iPhone, unless opened from the Home Screen
  if (Notification.permission === "denied") return "blocked";
  return wanted && Notification.permission === "granted" ? "on" : "off";
}
let settings: AlertSettings = { sound, notify: notifyState() };
const listeners = new Set<() => void>();
export const alertSettings = () => settings;
export const onAlertSettings = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

function changed() {
  const next = { sound, notify: notifyState() };
  if (next.sound === settings.sound && next.notify === settings.notify) return;
  settings = next;
  listeners.forEach((l) => l());
  void share();
}

export function setSound(on: boolean) {
  sound = on;
  save(SOUND, on);
  changed();
  if (on) void chime(); // so Dan hears what it sounds like
}

/** Must be called from a click: browsers only ask for permission then. */
export async function setNotify(on: boolean): Promise<void> {
  wanted = on;
  save(NOTIFY, on);
  if (on && "Notification" in window && Notification.permission === "default") await Notification.requestPermission();
  changed();
}

/** Called from the Start click: lets the chime play later, and asks about notifications the first time they'd be useful. */
export function armAlerts(planned: boolean) {
  if (!planned) return;
  if (sound) unlock();
  if (wanted && "Notification" in window && Notification.permission === "default") void setNotify(true);
}

// ---- The chime ----

let audio: AudioContext | undefined;
let unlocked = false;

/** Making the player holds the page up for a moment (63 ms measured), so it is made while the app rests,
 *  not on the press that starts a session. An iPhone only trusts one made on a press. */
function readySound() {
  if (audio || !sound || !("AudioContext" in window) || /iPhone|iPad/.test(navigator.userAgent)) return;
  try { audio = new AudioContext(); } catch { /* made on the press instead */ }
}

/** Browsers only allow sound that begins with a click or key press, so the player is started on one and then rests. */
function unlock() {
  if (unlocked || !("AudioContext" in window)) return;
  try {
    const made = (audio ??= new AudioContext());
    unlocked = true;
    void made.resume().then(() => { if (!ringing) return made.suspend(); }).catch(() => undefined);
  } catch { audio = undefined; }
}

let ringing = 0;
const CHIME_S = 2.4;

/** Three soft rising bells. Returns whether they could be played. */
async function chime(): Promise<boolean> {
  unlock();
  const ctx = audio;
  if (!ctx) return false;
  ringing++;
  try {
    // resume() waits for ever when the browser won't allow sound yet.
    await Promise.race([ctx.resume(), new Promise((done) => setTimeout(done, 500))]);
    if (ctx.state !== "running") return false;
    const start = ctx.currentTime + 0.05;
    [587.33, 880, 1174.66].forEach((pitch, i) => {
      for (const [ratio, level] of [[1, 0.28], [2.76, 0.05]] as const) {
        const tone = ctx.createOscillator();
        const gain = ctx.createGain();
        const from = start + i * 0.22;
        tone.frequency.value = pitch * ratio;
        gain.gain.setValueAtTime(0, from);
        gain.gain.linearRampToValueAtTime(level, from + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, from + 1.6);
        tone.connect(gain).connect(ctx.destination);
        tone.start(from);
        tone.stop(from + 1.7);
      }
    });
    return true;
  } catch {
    return false;
  } finally {
    // A running audio player costs power, so it rests again once the bells have faded.
    setTimeout(() => { if (--ringing === 0) void ctx.suspend().catch(() => undefined); }, CHIME_S * 1000);
  }
}

// ---- Ringing ----

const tagOf = (at: number) => `focus-${at}`;
/** Opening the app long after the time must not ring. Hidden windows can run up to a minute late. */
const LATE_MS = 90_000;
/** By this long after the time, the server's push has already shown it. */
const PUSHED_MS = 5_000;

async function ring(alert: Alert) {
  const late = Date.now() - alert.at;
  if (late > LATE_MS || !(await claim(alert.at))) return;
  const played = sound && (await chime());
  if (settings.notify !== "on" || (late > PUSHED_MS && shared.includes(alert.at))) return;
  const options = { body: alert.body, tag: tagOf(alert.at), icon: "/icon-192.png?v=2", silent: played || !sound };
  try {
    const worker = await navigator.serviceWorker?.getRegistration();
    if (worker) await worker.showNotification(alert.title, options);
    else new Notification(alert.title, options);
  } catch (err) {
    console.error("Could not show the timer notification", err);
  }
}

/** With the app open twice, only the first window to get here rings. */
const RUNG = "timer.alerted";
const claim = (at: number) => db.transaction("rw", db.meta, async () => {
  if ((await getMeta<number>(db, RUNG) ?? 0) >= at) return false;
  await db.meta.put({ key: RUNG, value: at });
  return true;
}).catch(() => true);

// ---- Telling the service worker and the server ----

let ahead: Alert[] = [];
/** The times the server has agreed to push. Kept across reloads, so a pause made offline still cancels them later. */
const SHARED = "entelechy.alert.shared";
let shared: number[] = (() => { try { return JSON.parse(localStorage.getItem(SHARED) ?? "[]") as number[]; } catch { return []; } })();
let failed = false;
let queue: Promise<unknown> = Promise.resolve();

/** One at a time, so a pause can never overtake the start before it. Each turn sends what is true by then. */
function share(): Promise<unknown> {
  return (queue = queue.then(async () => {
    const list = settings.notify === "on" ? ahead : [];
    try {
      if ("caches" in window) {
        const words = list.map((a) => ({ ...a, tag: tagOf(a.at), silent: !sound }));
        await (await caches.open("entelechy-alerts")).put("/alerts", Response.json(words));
      }
      const at = list.map((a) => a.at);
      if (!failed && at.join() === shared.join()) return;
      const endpoint = at.length ? await subscription() : undefined;
      if (at.length && !endpoint) return;
      const res = await fetch("/api/alerts", {
        method: "PUT", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ at, endpoint }),
      });
      if (res.ok) {
        shared = at;
        try { localStorage.setItem(SHARED, JSON.stringify(at)); } catch { /* only matters after a reload */ }
      }
      failed = !res.ok && res.status !== 401; // an unpaired device still rings by itself
    } catch {
      failed = true; // offline: tried again when the connection is back
    }
  }));
}

async function subscription(): Promise<string | undefined> {
  const worker = await navigator.serviceWorker?.getRegistration();
  if (!worker?.pushManager) return undefined;
  const existing = await worker.pushManager.getSubscription();
  if (existing) return existing.endpoint;
  const res = await fetch("/api/alerts/key");
  if (!res.ok) return undefined;
  const { key } = (await res.json()) as { key: string };
  return (await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })).endpoint;
}

// ---- Watching the timer ----

/** Hidden windows slow their own timers to once a minute, but not a worker's. */
function steadyTimer(fire: () => void): { set: (ms: number | null) => void; stop: () => void } {
  let own: ReturnType<typeof setTimeout> | undefined;
  let worker: Worker | undefined;
  return {
    set(ms) {
      clearTimeout(own);
      if (ms !== null) {
        own = setTimeout(fire, ms);
        if (!worker) {
          try {
            const code = "let t;onmessage=e=>{clearTimeout(t);if(e.data!==null)t=setTimeout(()=>postMessage(0),e.data)}";
            const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
            worker = new Worker(url);
            URL.revokeObjectURL(url);
            worker.onmessage = fire;
          } catch { /* the page's own timer still runs */ }
        }
      }
      worker?.postMessage(ms);
    },
    stop() { clearTimeout(own); worker?.terminate(); },
  };
}

/** Runs for as long as the app is open, whichever module is showing. */
export function watchAlerts(): () => void {
  const timer = steadyTimer(() => ringDue());
  const plan = () => timer.set(ahead.length ? Math.max(0, ahead[0]!.at - Date.now()) : null);
  const ringDue = () => {
    const now = Date.now();
    const due = ahead.filter((a) => a.at <= now);
    ahead = ahead.filter((a) => a.at > now);
    const newest = due.pop(); // after a long sleep, only the latest still matters
    if (newest) void ring(newest);
    plan();
  };

  // Asked for outside the live query, which may only read: the first ask makes the ID.
  let sub: Subscription | undefined;
  let stopped = false;
  const watch = (mine: string) => liveQuery(async () => {
    const round = (await getMeta<Round | null>(db, ROUND)) ?? null;
    const session = (await loadSessions(db)).sessions.find((s) => s.deviceId === mine && s.state !== "finished" && !s.discarded) ?? null;
    const id = session?.activityId;
    const name = id ? (await loadActivities(db)).all.find((a) => a.id === id)?.name : undefined;
    return { round, session, name };
  }).subscribe({
    next: ({ round, session, name }) => {
      ringDue(); // finishing a round changes the list at the very moment it is due
      ahead = alertsAhead(session, round, name, Date.now());
      plan();
      void share();
    },
    error: (err) => console.error("Could not watch the timer for alerts", err),
  });
  deviceId(db).then((mine) => { if (!stopped) sub = watch(mine); }).catch((err) => console.error("Could not watch the timer for alerts", err));

  const forget = prepare(readySound);
  // After a reload the sound needs a new click or key press before it may play.
  const touched = () => { if (sound && ahead.length) unlock(); };
  const back = () => {
    changed(); // permission may have been changed in the browser's settings
    if (document.visibilityState === "visible") ringDue();
    if (failed) void share();
  };
  window.addEventListener("pointerdown", touched);
  window.addEventListener("keydown", touched);
  window.addEventListener("online", back);
  document.addEventListener("visibilitychange", back);
  const opened = (e: MessageEvent) => {
    if ((e.data as { type?: unknown } | null)?.type === "open-sanctuary") location.hash = "#/sanctuary";
  };
  navigator.serviceWorker?.addEventListener("message", opened);
  return () => {
    stopped = true;
    forget();
    sub?.unsubscribe();
    timer.stop();
    window.removeEventListener("pointerdown", touched);
    window.removeEventListener("keydown", touched);
    window.removeEventListener("online", back);
    document.removeEventListener("visibilitychange", back);
    navigator.serviceWorker?.removeEventListener("message", opened);
  };
}
