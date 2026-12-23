/**
 * The focus timer's rules (D-031, D-023, R4/R7, review 004).
 *
 * A session is a list of timestamped events, never a ticking counter, so it is
 * correct however long a device sleeps or a phone stays locked. Everything the
 * app shows is worked out from the events by the functions below.
 *
 * Only unpaused time counts (D-031). A session is counted on the day it
 * started, even if it crosses midnight (review 004).
 */
import { dayKey, HOME_TIME_ZONE } from "./day";

export type TimerEventType = "start" | "pause" | "resume" | "finish";

export interface TimerEvent {
  type: TimerEventType;
  /** Milliseconds since 1970, UTC. */
  at: number;
}

export type SessionState = "running" | "paused" | "finished";

/** A span of unpaused time, [from, to). */
export interface Span {
  from: number;
  to: number;
}

/** An unfinished session left alone this long is settled on the next open. */
export const SETTLE_GAP_MS = 10 * 60_000;

/** Sessions with more focus than this are confirmed or trimmed (D-023). */
export const LONG_SESSION_MS = 3 * 60 * 60_000;

export type CheckResult = { ok: true } | { ok: false; problem: string };

const NEXT: Record<SessionState | "new", Partial<Record<TimerEventType, SessionState>>> = {
  new: { start: "running" },
  running: { pause: "paused", finish: "finished" },
  paused: { resume: "running", finish: "finished" },
  finished: {},
};

/** Checks that events form a valid session: start, then pause/resume pairs, then at most one finish. */
export function checkEvents(events: readonly TimerEvent[]): CheckResult {
  if (events.length === 0) return { ok: false, problem: "no events" };
  let state: SessionState | "new" = "new";
  let last = -Infinity;
  for (const [i, e] of events.entries()) {
    if (!Number.isFinite(e.at)) return { ok: false, problem: `event ${i} has no valid time` };
    if (e.at < last) return { ok: false, problem: `event ${i} (${e.type}) is earlier than the one before` };
    const next: SessionState | undefined = NEXT[state][e.type];
    if (!next) return { ok: false, problem: `event ${i} (${e.type}) cannot follow ${state}` };
    state = next;
    last = e.at;
  }
  return { ok: true };
}

function assertValid(events: readonly TimerEvent[]): void {
  const result = checkEvents(events);
  if (!result.ok) throw new Error(`Invalid timer session: ${result.problem}`);
}

export function sessionState(events: readonly TimerEvent[]): SessionState {
  assertValid(events);
  const last = events[events.length - 1]!;
  if (last.type === "finish") return "finished";
  if (last.type === "pause") return "paused";
  return "running";
}

export function startedAt(events: readonly TimerEvent[]): number {
  assertValid(events);
  return events[0]!.at;
}

/**
 * The unpaused spans of a session. For a running session, `until` closes the
 * open span (usually "now"). `trimEnd`, if set, cuts everything after it.
 */
export function focusSpans(events: readonly TimerEvent[], until?: number, trimEnd?: number | null): Span[] {
  assertValid(events);
  const spans: Span[] = [];
  let openFrom: number | null = null;
  for (const e of events) {
    if (e.type === "start" || e.type === "resume") openFrom = e.at;
    else if (openFrom !== null) {
      spans.push({ from: openFrom, to: e.at });
      openFrom = null;
    }
  }
  if (openFrom !== null) {
    if (until === undefined) throw new Error("A running session needs an `until` time");
    spans.push({ from: openFrom, to: Math.max(openFrom, until) });
  }
  const cut = trimEnd ?? Infinity;
  return spans
    .map((s) => ({ from: s.from, to: Math.min(s.to, cut) }))
    .filter((s) => s.to > s.from);
}

export function focusMs(events: readonly TimerEvent[], until?: number, trimEnd?: number | null): number {
  return focusSpans(events, until, trimEnd).reduce((sum, s) => sum + (s.to - s.from), 0);
}

/**
 * When a running session reaches its planned length, or null if it is not
 * running or had already reached it before the last pause.
 */
export function plannedEnd(events: readonly TimerEvent[], plannedMin: number): number | null {
  if (sessionState(events) !== "running") return null;
  const last = events[events.length - 1]!.at;
  const left = plannedMin * 60_000 - focusMs(events, last);
  return left > 0 ? last + left : null;
}

/** True when an unfinished session was last seen long enough ago that Dan should settle it. */
export function needsSettling(events: readonly TimerEvent[], lastSeen: number, now: number): boolean {
  return sessionState(events) !== "finished" && now - lastSeen > SETTLE_GAP_MS;
}

/** The finish event for "Finish at last seen": never earlier than the session's last event. */
export function finishAtLastSeen(events: readonly TimerEvent[], lastSeen: number): TimerEvent {
  if (sessionState(events) === "finished") throw new Error("Session is already finished");
  const last = events[events.length - 1]!;
  return { type: "finish", at: Math.max(last.at, lastSeen) };
}

/** True when a session's focus is over three hours, so it must be confirmed or trimmed (D-023). */
export function needsLongCheck(events: readonly TimerEvent[], until?: number, trimEnd?: number | null): boolean {
  return focusMs(events, until, trimEnd) > LONG_SESSION_MS;
}

/** A finished (or settled) session as the totals see it. */
export interface CountedSession {
  id: string;
  events: readonly TimerEvent[];
  trimEnd?: number | null;
}

/**
 * Splits overlapping focus time between sessions so it is counted once
 * (R4/R7: two devices offline at once; Euly's security review H8).
 *
 * Rule: the session that started earlier keeps the overlapping time; equal
 * starts are broken by ID. The result is the same whatever order sessions are
 * given in. Every total (day focus, XP) must be built from this, not from
 * `focusMs` of each session alone.
 */
export function creditedSpans(sessions: readonly CountedSession[]): Map<string, Span[]> {
  const ordered = [...sessions].sort((a, b) => startedAt(a.events) - startedAt(b.events) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const taken: Span[] = [];
  const result = new Map<string, Span[]>();
  for (const s of ordered) {
    if (sessionState(s.events) !== "finished") throw new Error(`Session ${s.id} is not finished`);
    const mine: Span[] = [];
    for (const span of focusSpans(s.events, undefined, s.trimEnd)) {
      mine.push(...subtract(span, taken));
    }
    result.set(s.id, mine);
    for (const span of mine) {
      // Insert in place rather than re-sorting everything each session (this ran every second on the Cockpit).
      let lo = 0, hi = taken.length;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (taken[mid]!.from < span.from) lo = mid + 1; else hi = mid; }
      taken.splice(lo, 0, span);
    }
  }
  return result;
}

/** Parts of `span` not covered by any of `taken` (sorted by `from`, not overlapping). */
function subtract(span: Span, taken: readonly Span[]): Span[] {
  const out: Span[] = [];
  let cursor = span.from;
  // Taken spans never overlap, so their ends are sorted too: skip straight to the first that ends after the span starts.
  let lo = 0, hi = taken.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (taken[mid]!.to <= cursor) lo = mid + 1; else hi = mid; }
  for (let i = lo; i < taken.length; i++) {
    const t = taken[i]!;
    if (t.from >= span.to) break;
    if (t.to <= cursor) continue;
    if (t.from > cursor) out.push({ from: cursor, to: t.from });
    cursor = Math.max(cursor, t.to);
    if (cursor >= span.to) break;
  }
  if (cursor < span.to) out.push({ from: cursor, to: span.to });
  return out;
}

/** Overlapping focus time between two sessions, in ms: shown to Dan after a sync so he can keep one. */
export function overlapMs(a: CountedSession, b: CountedSession): number {
  let total = 0;
  for (const x of focusSpans(a.events, undefined, a.trimEnd)) {
    for (const y of focusSpans(b.events, undefined, b.trimEnd)) {
      total += Math.max(0, Math.min(x.to, y.to) - Math.max(x.from, y.from));
    }
  }
  return total;
}

/** What `creditedSpans` gives. Functions that need it take it ready made, so one screen works it out once. */
export type Credited = ReadonlyMap<string, readonly Span[]>;

/** Credited focus per day ("2027-03-28" → ms), each session counted on the day it started. */
export function focusByDay(sessions: readonly CountedSession[], timeZone: string = HOME_TIME_ZONE, credited: Credited = creditedSpans(sessions)): Map<string, number> {
  const days = new Map<string, number>();
  for (const s of sessions) {
    const ms = (credited.get(s.id) ?? []).reduce((sum, sp) => sum + (sp.to - sp.from), 0);
    const day = dayKey(startedAt(s.events), timeZone);
    days.set(day, (days.get(day) ?? 0) + ms);
  }
  return days;
}

/** Longest planned length a session can carry (records.ts allows 1 to 600 minutes). */
export const MAX_PLANNED_MIN = 600;

/**
 * Reads a timer length Dan types: "45", "45m", "1h", "1h30", "1h 30m", "1:30"
 * or "90 min". Returns whole minutes from 1 to 600, or null if it isn't a
 * length. For the free-choice timer length Dan asked for on 17 December.
 */
export function parsePlannedLength(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/\s+/g, " ");
  let min: number | null = null;
  let m: RegExpExecArray | null;
  if ((m = /^(\d{1,3})\s*(m|min|mins|minutes?)?$/.exec(t))) min = Number(m[1]);
  else if ((m = /^(\d{1,2}):([0-5]\d)$/.exec(t))) min = Number(m[1]) * 60 + Number(m[2]);
  else if ((m = /^(\d{1,2})\s*(h|hr|hrs|hours?)(?:\s*(\d{1,2})\s*(m|min|mins|minutes?)?)?$/.exec(t))) min = Number(m[1]) * 60 + Number(m[3] ?? 0);
  return min !== null && min >= 1 && min <= MAX_PLANNED_MIN ? min : null;
}
