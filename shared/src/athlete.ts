/**
 * Athlete (D-055): morning and night stretch routines, and a workout log for
 * home workouts. Everything is kept as records (D-050) and worked out here:
 * the routines Dan has set, what he has logged, his last numbers per exercise,
 * streaks and the XP Athlete earns. Screens are ChatGPT's to design.
 */
import { addDays } from "./chronos";
import { dayKey } from "./day";
import type { AthleteEvent } from "./progression/facts";
import type { EntRecord } from "./records";
import type { XpGain } from "./xp";

export const STRETCH_KINDS = ["morning", "night"] as const;
export type StretchKind = (typeof STRETCH_KINDS)[number];

/* ---------- limits (shared with record validation) ---------- */
export const MAX_MOVES = 30;
export const MAX_MOVE_NAME = 40;
export const MOVE_SECONDS = { min: 5, max: 600 } as const;
export const MAX_EXERCISES = 30;
export const MAX_EXERCISE_NAME = 60;
export const MAX_SETS = 20;
export const MAX_WORKOUT_TITLE = 60;
export const MAX_REPS = 1000;
export const MAX_KG = 500;
export const MAX_SET_SECONDS = 3600;
export const MAX_WORKOUT_MIN = 300;

/* ---------- routines ---------- */

/** One move of a stretch routine, held for `seconds`. */
export interface Move { name: string; seconds: number }
/** A whole routine. `routine.set` carries it again in full; latest wins per kind. */
export interface RoutineBody { kind: StretchKind; moves: Move[] }
export interface Routine extends RoutineBody {
  /** False while Dan has not set his own and the recommended routine shows. */
  custom: boolean;
}

/**
 * The recommended routines (D-073, R11), the same every day and covering the
 * whole body: 10 minutes in the morning, mostly moving with short 30 s holds
 * (it also starts the warm-up for 06:05 training), and 15 minutes of longer
 * holds at night, neck to calves, for flexibility and recovery. Both keep the
 * best of Dan's own lists (couch, frog, criss-cross, pigeon, seated splits).
 * Every move has a guide drawing.
 */
export const DEFAULT_ROUTINES: Record<StretchKind, readonly Move[]> = {
  morning: [
    { name: "Neck rolls", seconds: 30 },
    { name: "Shoulder rolls", seconds: 30 },
    { name: "Cat-cow", seconds: 40 },
    { name: "World's greatest stretch left", seconds: 40 },
    { name: "World's greatest stretch right", seconds: 40 },
    { name: "Leg swings left", seconds: 30 },
    { name: "Leg swings right", seconds: 30 },
    { name: "Hip circles", seconds: 30 },
    { name: "Ankle rocks left", seconds: 30 },
    { name: "Ankle rocks right", seconds: 30 },
    { name: "Couch stretch left", seconds: 30 },
    { name: "Couch stretch right", seconds: 30 },
    { name: "Frog stretch", seconds: 30 },
    { name: "Criss-cross and reach left", seconds: 30 },
    { name: "Criss-cross and reach right", seconds: 30 },
    { name: "Downward dog", seconds: 40 },
    { name: "Reverse lunges", seconds: 40 },
    { name: "High knee march", seconds: 40 },
  ],
  night: [
    { name: "Neck rolls", seconds: 30 },
    { name: "Calf stretch left", seconds: 30 },
    { name: "Calf stretch right", seconds: 30 },
    { name: "Hip flexor stretch left", seconds: 45 },
    { name: "Hip flexor stretch right", seconds: 45 },
    { name: "Kneeling quad stretch left", seconds: 45 },
    { name: "Kneeling quad stretch right", seconds: 45 },
    { name: "Resting pigeon left", seconds: 45 },
    { name: "Resting pigeon right", seconds: 45 },
    { name: "Child's pose", seconds: 45 },
    { name: "Child's pose left", seconds: 30 },
    { name: "Child's pose right", seconds: 30 },
    { name: "Seal", seconds: 30 },
    { name: "Thread the needle left", seconds: 30 },
    { name: "Thread the needle right", seconds: 30 },
    { name: "Seated hamstring left", seconds: 45 },
    { name: "Seated hamstring right", seconds: 45 },
    { name: "Seated split", seconds: 45 },
    { name: "Seated side opener left", seconds: 30 },
    { name: "Seated side opener right", seconds: 30 },
    { name: "Butterfly", seconds: 45 },
    { name: "Lying twist left", seconds: 30 },
    { name: "Lying twist right", seconds: 30 },
    { name: "Legs up the wall", seconds: 45 },
  ],
};

/**
 * D-070: Dan asked to clear every earlier routine and start from the
 * recommended ones. Routines saved before this moment (London 23:00, 22
 * December 2026, D-073) are ignored; anything saved after it counts as his own.
 */
export const ROUTINES_RESET_AT = Date.UTC(2026, 11, 22, 23, 0);

const later = (a: { at: number; id: string }, b: { at: number; id: string }) => a.at > b.at || (a.at === b.at && a.id > b.id);

/** The morning and night routines: Dan's latest `routine.set` since the reset for each, or the recommended one. */
export function foldRoutines(records: readonly EntRecord[]): Record<StretchKind, Routine> {
  const latest = new Map<StretchKind, { body: RoutineBody; at: number; id: string }>();
  for (const r of records) {
    if (r.kind !== "routine.set" || r.createdAt < ROUTINES_RESET_AT) continue;
    const body = r.body as RoutineBody;
    const next = { body, at: r.createdAt, id: r.id };
    const prev = latest.get(body.kind);
    if (!prev || later(next, prev)) latest.set(body.kind, next);
  }
  const pick = (kind: StretchKind): Routine => {
    const mine = latest.get(kind);
    return mine ? { kind, moves: mine.body.moves.map((m) => ({ ...m })), custom: true } : { kind, moves: DEFAULT_ROUTINES[kind].map((m) => ({ ...m })), custom: false };
  };
  return { morning: pick("morning"), night: pick("night") };
}

export const routineSeconds = (moves: readonly Move[]) => moves.reduce((s, m) => s + m.seconds, 0);

/** Where a routine is after `elapsedMs` of (unpaused) running: for the per-move timer. */
export interface RoutinePosition {
  /** Index of the current move; equals `moves.length` once done. */
  index: number;
  /** Whole seconds left in the current move (rounded up), 0 once done. */
  secondsLeft: number;
  /** Share of the whole routine done, 0 to 1. */
  progress: number;
  done: boolean;
}

export function routineAt(moves: readonly Move[], elapsedMs: number): RoutinePosition {
  const totalMs = routineSeconds(moves) * 1000;
  let left = Math.max(0, elapsedMs);
  for (let i = 0; i < moves.length; i++) {
    const ms = moves[i]!.seconds * 1000;
    if (left < ms) return { index: i, secondsLeft: Math.ceil((ms - left) / 1000), progress: totalMs ? Math.max(0, elapsedMs) / totalMs : 1, done: false };
    left -= ms;
  }
  return { index: moves.length, secondsLeft: 0, progress: 1, done: true };
}

/* ---------- logs ---------- */

/** Dan finished (or ticked off) a stretch routine at `at`. */
export interface StretchBody { kind: StretchKind; at: number }
export interface StretchLog extends StretchBody { id: string }

/** One set: reps, and optionally the weight used or how long it was held (a plank). */
export interface WorkoutSet { reps: number; kg?: number; seconds?: number }
export interface Exercise { name: string; sets: WorkoutSet[] }
/** A workout: the whole workout again on each edit, latest wins. `minutes` is optional. */
export interface WorkoutBody { at: number; title: string; exercises: Exercise[]; minutes?: number }
export interface Workout extends WorkoutBody { id: string }

export interface AthleteLog {
  /** Oldest first. */
  stretches: StretchLog[];
  /** Oldest first. */
  workouts: Workout[];
}

/** Stretches and workouts, with deleted ones left out and the latest edit of each workout. */
export function foldAthlete(records: readonly EntRecord[]): AthleteLog {
  const deleted = new Set(records.filter((r) => r.kind === "athlete.delete").map((r) => r.ref));
  const stretches = new Map<string, StretchLog>();
  const workouts = new Map<string, { body: WorkoutBody; at: number; id: string }>();
  for (const r of records) {
    if (deleted.has(r.ref)) continue;
    if (r.kind === "stretch.done" && !stretches.has(r.ref)) stretches.set(r.ref, { id: r.ref, ...(r.body as StretchBody) });
    if (r.kind === "workout.create" || r.kind === "workout.edit") {
      const next = { body: r.body as WorkoutBody, at: r.createdAt, id: r.id };
      const prev = workouts.get(r.ref);
      if (!prev || later(next, prev)) workouts.set(r.ref, next);
    }
  }
  const byAt = <T extends { at: number; id: string }>(a: T, b: T) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  return {
    stretches: [...stretches.values()].sort(byAt),
    workouts: [...workouts.entries()].map(([id, v]) => ({ id, ...v.body })).sort(byAt),
  };
}

/** A workout counts once it has at least one set. */
export const workoutCounts = (w: WorkoutBody) => w.exercises.some((e) => e.sets.length > 0);

/** What progression needs (D-054): every stretch and every workout that counts. */
export function athleteEvents(log: AthleteLog): AthleteEvent[] {
  return [
    ...log.stretches.map((s) => ({ id: s.id, kind: s.kind, at: s.at })),
    ...log.workouts.filter(workoutCounts).map((w) => ({ id: w.id, kind: "workout" as const, at: w.at })),
  ].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/* ---------- last numbers ---------- */

const key = (name: string) => name.trim().toLowerCase().replace(/\s+/g, " ");

export interface LastNumbers {
  workoutId: string;
  at: number;
  sets: WorkoutSet[];
  /** Best set by reps (then weight, then time), so Dan can see what to beat. */
  best: WorkoutSet;
}

/** The last time Dan did an exercise (names match ignoring case and spacing) before `before`, or null. */
export function lastNumbers(workouts: readonly Workout[], name: string, before = Infinity, exceptId?: string): LastNumbers | null {
  const k = key(name);
  for (let i = workouts.length - 1; i >= 0; i--) {
    const w = workouts[i]!;
    if (w.at >= before || w.id === exceptId) continue;
    const ex = w.exercises.find((e) => key(e.name) === k && e.sets.length > 0);
    if (!ex) continue;
    const best = ex.sets.reduce((a, b) => (b.reps > a.reps || (b.reps === a.reps && ((b.kg ?? 0) > (a.kg ?? 0) || ((b.kg ?? 0) === (a.kg ?? 0) && (b.seconds ?? 0) > (a.seconds ?? 0)))) ? b : a));
    return { workoutId: w.id, at: w.at, sets: ex.sets.map((s) => ({ ...s })), best: { ...best } };
  }
  return null;
}

/** Every exercise name Dan has used, most recently used first, for a picker. */
export function exerciseNames(workouts: readonly Workout[]): string[] {
  const seen = new Map<string, string>();
  for (let i = workouts.length - 1; i >= 0; i--) {
    for (const e of workouts[i]!.exercises) if (!seen.has(key(e.name))) seen.set(key(e.name), e.name.trim());
  }
  return [...seen.values()];
}

/* ---------- streaks ---------- */

/** Monday of the London week holding `day`. */
function mondayOf(day: string): string {
  const dow = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(day, -dow);
}

export interface Streak {
  kind: AthleteEvent["kind"];
  /** Stretches run by day; workouts by week (Monday to Sunday), since home workouts are not daily. */
  unit: "day" | "week";
  /** Days (or weeks) in a row up to now. Still alive if today (this week) is not done yet but yesterday (last week) was. */
  current: number;
  best: number;
  /** Done today (stretches) or this week (workouts). */
  doneNow: boolean;
}

function run(periods: ReadonlySet<string>, now: string, step: (p: string, n: number) => string): { current: number; best: number } {
  const sorted = [...periods].sort();
  let best = 0;
  let len = 0;
  let prev: string | null = null;
  for (const p of sorted) {
    len = prev !== null && step(prev, 1) === p ? len + 1 : 1;
    best = Math.max(best, len);
    prev = p;
  }
  let current = 0;
  let cursor = periods.has(now) ? now : step(now, -1);
  while (periods.has(cursor)) { current++; cursor = step(cursor, -1); }
  return { current, best };
}

export function streak(events: readonly AthleteEvent[], kind: AthleteEvent["kind"], today: string): Streak {
  const mine = events.filter((e) => e.kind === kind && dayKey(e.at) <= today);
  if (kind === "workout") {
    const weeks = new Set(mine.map((e) => mondayOf(dayKey(e.at))));
    const now = mondayOf(today);
    return { kind, unit: "week", ...run(weeks, now, (w, n) => addDays(w, 7 * n)), doneNow: weeks.has(now) };
  }
  const days = new Set(mine.map((e) => dayKey(e.at)));
  return { kind, unit: "day", ...run(days, today, addDays), doneNow: days.has(today) };
}

/* ---------- XP (D-055) ---------- */

export const STRETCH_XP = 10;
export const WORKOUT_XP = 30;
export const WORKOUTS_PER_DAY_XP = 2;
/** D-057: a football match earns 30 XP (up to two a day), and a day with any test result earns 10 XP once. */
export const MATCH_XP = 30;
export const MATCHES_PER_DAY_XP = 2;
export const TEST_DAY_XP = 10;
const XP_FOR: Record<AthleteEvent["kind"], { xp: number; perDay: number }> = {
  morning: { xp: STRETCH_XP, perDay: 1 },
  night: { xp: STRETCH_XP, perDay: 1 },
  workout: { xp: WORKOUT_XP, perDay: WORKOUTS_PER_DAY_XP },
  match: { xp: MATCH_XP, perDay: MATCHES_PER_DAY_XP },
  test: { xp: TEST_DAY_XP, perDay: 1 },
};

/**
 * Athlete XP, dated when each was done: each stretch routine earns once a day,
 * and up to two workouts a day earn; so do up to two football matches, and a
 * day with test results earns once (D-057). Deleting a log takes its XP back.
 */
export function athleteGains(events: readonly AthleteEvent[] | null): XpGain[] {
  const counted = new Map<string, number>();
  const out: XpGain[] = [];
  const sorted = [...(events ?? [])].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const e of sorted) {
    const k = `${e.kind}:${dayKey(e.at)}`;
    const n = counted.get(k) ?? 0;
    const rule = XP_FOR[e.kind];
    if (n >= rule.perDay) continue;
    counted.set(k, n + 1);
    out.push({ at: e.at, source: "athlete", ref: e.id, xp: rule.xp });
  }
  return out;
}

/* ---------- today, for Cockpit ---------- */

export interface AthleteToday {
  morning: { done: boolean; routine: Routine; minutes: number; streak: Streak };
  night: { done: boolean; routine: Routine; minutes: number; streak: Streak };
  /** Workouts logged today, oldest first. */
  workouts: Workout[];
  workoutStreak: Streak;
}

export function athleteToday(routines: Record<StretchKind, Routine>, log: AthleteLog, today: string): AthleteToday {
  const events = athleteEvents(log);
  const part = (kind: StretchKind) => {
    const s = streak(events, kind, today);
    return { done: s.doneNow, routine: routines[kind], minutes: Math.ceil(routineSeconds(routines[kind].moves) / 60), streak: s };
  };
  return {
    morning: part("morning"),
    night: part("night"),
    workouts: log.workouts.filter((w) => dayKey(w.at) === today),
    workoutStreak: streak(events, "workout", today),
  };
}
