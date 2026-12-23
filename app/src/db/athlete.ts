/**
 * Athlete storage (D-055): stretch routines, stretches done and workouts.
 * Everything shown (last numbers, streaks, XP) is worked out in
 * shared/src/athlete.ts from these records.
 */
import {
  athleteEvents, foldAthlete, foldRoutines, type AthleteLog, type Move, type Routine, type StretchKind, type WorkoutBody,
} from "../../../shared/src/athlete";
import { newId } from "../../../shared/src/ids";
import { foldSport, SPORT_KINDS, sportEvents } from "../../../shared/src/sport";
import type { AthleteEvent } from "../../../shared/src/progression";
import { folded, type EntelechyDb } from "./db";
import { write } from "./write";

export interface AthleteData extends AthleteLog {
  routines: Record<StretchKind, Routine>;
  /** What progression() takes as `athlete`. */
  events: AthleteEvent[];
}

const ATHLETE_KINDS = ["routine.set", "stretch.done", "workout.create", "workout.edit", "athlete.delete", ...SPORT_KINDS] as const;
export const loadAthlete: (db: EntelechyDb) => Promise<AthleteData> = folded(ATHLETE_KINDS, (records) => {
  const log = foldAthlete(records);
  // Matches and test results earn XP too (D-057).
  const events = [...athleteEvents(log), ...sportEvents(foldSport(records))].sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return { ...log, routines: foldRoutines(records), events };
});

/** Save Dan's own morning or night routine (the whole list of moves, in order). */
export async function setRoutine(db: EntelechyDb, kind: StretchKind, moves: readonly Move[], now = Date.now()): Promise<void> {
  await write(db, "routine.set", newId(now), { kind, moves: moves.map((m) => ({ name: m.name.trim(), seconds: m.seconds })) }, { now });
}

/** Dan finished or ticked off a stretch routine (at `at`, now by default). */
export async function logStretch(db: EntelechyDb, kind: StretchKind, at?: number, now = Date.now()): Promise<string> {
  const id = newId(now);
  await write(db, "stretch.done", id, { kind, at: at ?? now }, { now });
  return id;
}

const clean = (w: WorkoutBody): WorkoutBody => ({
  at: w.at,
  title: w.title.trim(),
  exercises: w.exercises.map((e) => ({ name: e.name.trim(), sets: e.sets.map((s) => ({ reps: s.reps, ...(s.kg !== undefined ? { kg: s.kg } : {}), ...(s.seconds !== undefined ? { seconds: s.seconds } : {}) })) })),
  ...(w.minutes !== undefined ? { minutes: w.minutes } : {}),
});

export async function logWorkout(db: EntelechyDb, workout: WorkoutBody, now = Date.now()): Promise<string> {
  const id = newId(now);
  await write(db, "workout.create", id, clean(workout), { now });
  return id;
}

/** Correct a workout: pass the whole workout again. */
export async function editWorkout(db: EntelechyDb, id: string, workout: WorkoutBody, now = Date.now()): Promise<void> {
  await write(db, "workout.edit", id, clean(workout), { now });
}

/** Remove a stretch or workout log; whatever it earned goes with it. */
export async function deleteAthleteLog(db: EntelechyDb, id: string, now = Date.now()): Promise<void> {
  await write(db, "athlete.delete", id, {}, { now });
}
