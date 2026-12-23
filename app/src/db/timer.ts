/**
 * Focus timer storage: turns timer records into sessions, and writes new
 * events only when they keep the session valid (shared/src/timer.ts).
 */
import { newId } from "../../../shared/src/ids";
import { sessionTopic, subjectTwins } from "../../../shared/src/chronos";
import type { EntRecord } from "../../../shared/src/records";
import { checkEvents, sessionState, type SessionState, type TimerEvent, type TimerEventType } from "../../../shared/src/timer";
import type { EntelechyDb } from "./db";
import { deviceId, write } from "./write";

export interface SessionView {
  id: string;
  deviceId: string;
  activityId: string | null;
  /** Planned length in minutes, if one was chosen at the start. */
  plannedMin: number | null;
  events: TimerEvent[];
  state: SessionState;
  trimEnd: number | null;
  confirmed: boolean;
  discarded: boolean;
  /** The subject Dan picked, or null when he left it (D-081). */
  subject: string | null;
}

const byTimeThenId = (a: EntRecord, b: EntRecord) =>
  (a.body as { at: number }).at - (b.body as { at: number }).at || (a.id < b.id ? -1 : 1);
const byCreatedThenId = (a: EntRecord, b: EntRecord) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1);

function eventsOf(records: EntRecord[]): TimerEvent[] {
  return records
    .filter((r): r is EntRecord<"timer.event"> => r.kind === "timer.event")
    .sort(byTimeThenId)
    .map((r) => ({ type: r.body.type, at: r.body.at }));
}

/** All sessions this device knows about, from storage. */
export async function loadSessions(db: EntelechyDb): Promise<{ sessions: SessionView[]; broken: string[] }> {
  const [timer, own] = await Promise.all([
    db.records.where("kind").startsWith("timer.").toArray(),
    db.records.where("kind").anyOf("activity.create", "activity.edit").toArray(),
  ]);
  return foldSessions([...timer, ...own]);
}

/**
 * The sessions in some records. The activity records turn one timed as "FM" into Further Maths; other kinds are passed over. Sessions whose events are invalid are
 * left out and reported in `broken`, unless Dan has already discarded them.
 */
export function foldSessions(records: readonly EntRecord[]): { sessions: SessionView[]; broken: string[] } {
  const twins = subjectTwins(records);
  const byRef = new Map<string, EntRecord[]>();
  for (const r of records) if (r.kind.startsWith("timer.")) byRef.set(r.ref, [...(byRef.get(r.ref) ?? []), r]);

  const sessions: SessionView[] = [];
  const broken: string[] = [];
  for (const [id, recs] of byRef) {
    const eventRecs = recs.filter((r): r is EntRecord<"timer.event"> => r.kind === "timer.event").sort(byTimeThenId);
    const events = eventsOf(eventRecs);
    if (!checkEvents(events).ok) {
      // A discard is how Dan acknowledges a broken session (review 006, M3).
      if (!recs.some((r) => r.kind === "timer.discard")) broken.push(id);
      continue;
    }
    const trims = recs.filter((r): r is EntRecord<"timer.trim"> => r.kind === "timer.trim").sort(byCreatedThenId);
    const subjects = recs.filter((r): r is EntRecord<"timer.subject"> => r.kind === "timer.subject").sort(byCreatedThenId);
    sessions.push({
      id,
      deviceId: eventRecs[0]!.deviceId,
      ...sessionTopic(eventRecs[0]!.body.activityId ?? null, subjects[subjects.length - 1]?.body.subject, twins),
      plannedMin: eventRecs[0]!.body.plannedMin ?? null,
      events,
      state: sessionState(events),
      trimEnd: trims.length ? trims[trims.length - 1]!.body.end : null,
      confirmed: recs.some((r) => r.kind === "timer.confirm"),
      discarded: recs.some((r) => r.kind === "timer.discard"),
    });
  }
  sessions.sort((a, b) => a.events[0]!.at - b.events[0]!.at);
  return { sessions, broken };
}

/** Meta key: when the app was last seen open with a session running here. */
export const LAST_SEEN = "timer.lastSeen";

/** This device's unfinished session, if any. */
export async function openSession(db: EntelechyDb): Promise<SessionView | null> {
  const me = await deviceId(db);
  const { sessions } = await loadSessions(db);
  return sessions.find((s) => s.deviceId === me && s.state !== "finished" && !s.discarded) ?? null;
}

async function addEvent(
  db: EntelechyDb, sessionId: string, type: TimerEventType, at: number, extra: { activityId?: string; plannedMin?: number } = {},
): Promise<void> {
  // Two presses in the same millisecond (Pause then End) would sort either way and
  // break the session, so a later event always lands at least 1 ms after the last.
  const last = Math.max(-Infinity, ...(await db.records.where({ kind: "timer.event", ref: sessionId }).toArray())
    .map((r) => (r.body as { at: number }).at));
  if (at <= last) at = last + 1;
  const body = { type, at, ...extra };
  await write(db, "timer.event", sessionId, body, {
    now: at,
    check: (siblings) => {
      const result = checkEvents([...eventsOf(siblings), { type, at }]);
      if (!result.ok) throw new Error(`Cannot ${type} this session: ${result.problem}`);
    },
  });
}

/** Starts a session on this device. Refuses if one is already open here. */
export async function startSession(
  db: EntelechyDb, opts: { now?: number; activityId?: string; plannedMin?: number } = {},
): Promise<string> {
  if (await openSession(db)) throw new Error("A session is already open on this device");
  const now = opts.now ?? Date.now();
  const id = newId(now);
  const extra: { activityId?: string; plannedMin?: number } = {};
  if (opts.activityId !== undefined) extra.activityId = opts.activityId;
  if (opts.plannedMin !== undefined) extra.plannedMin = opts.plannedMin;
  await addEvent(db, id, "start", now, extra);
  return id;
}

export const pauseSession = (db: EntelechyDb, id: string, now = Date.now()) => addEvent(db, id, "pause", now);
export const resumeSession = (db: EntelechyDb, id: string, now = Date.now()) => addEvent(db, id, "resume", now);
export const finishSession = (db: EntelechyDb, id: string, at = Date.now()) => addEvent(db, id, "finish", at);

/** Cuts a finished session's focus at `end` (D-031). The latest trim wins. */
export async function trimSession(db: EntelechyDb, id: string, end: number): Promise<void> {
  const events = eventsOf(await db.records.where({ kind: "timer.event", ref: id }).toArray());
  if (!checkEvents(events).ok || sessionState(events) !== "finished") throw new Error("Only a finished session can be trimmed");
  if (end < events[0]!.at) throw new Error("Cannot trim to before the session started");
  await write(db, "timer.trim", id, { end });
}

export const confirmSession = (db: EntelechyDb, id: string) => write(db, "timer.confirm", id, {});
export const discardSession = (db: EntelechyDb, id: string) => write(db, "timer.discard", id, {});
/** Says which subject a session was for, at any time, or null to clear it. The latest wins. */
export const setSubject = (db: EntelechyDb, id: string, subject: string | null) => write(db, "timer.subject", id, { subject });

/** When a broken session began, for telling Dan which one it is: its earliest event. */
export async function brokenSessionStart(db: EntelechyDb, id: string): Promise<number | null> {
  const ats = (await db.records.where({ kind: "timer.event", ref: id }).toArray()).map((r) => (r.body as { at: number }).at);
  return ats.length ? Math.min(...ats) : null;
}

/** Another device's unfinished session counts as live only this long after it started (review 006, S2). */
export const OTHER_DEVICE_LIVE_MS = 6 * 60 * 60_000;

/**
 * The session to show as running: this device's own, or else the newest one
 * running on another device, if it started recently. An old unfinished session
 * on another device (a phone left with the timer on) is not counted as live:
 * it is settled when that device is opened again.
 */
export function currentSession(sessions: readonly SessionView[], me: string | null, now: number): SessionView | null {
  const open = sessions.filter((s) => s.state !== "finished" && !s.discarded);
  const own = open.find((s) => s.deviceId === me);
  if (own) return own;
  const others = open.filter((s) => now - s.events[0]!.at <= OTHER_DEVICE_LIVE_MS);
  return others[others.length - 1] ?? null;
}
