/**
 * Storage for Athlete's scored sections (D-056): Workouts, Football and
 * Athletics tests and results, football matches, tactics boards and recovery
 * notes. Radars, personal bests and match totals are worked out in
 * shared/src/sport.ts from these records.
 */
import { foldAthlete } from "../../../shared/src/athlete";
import { newId } from "../../../shared/src/ids";
import {
  foldSport, SPORT_KINDS, withWorkouts, type BoardBody, type MatchBody, type RecoveryBody, type ResultBody, type SportData, type SportResult, type TestBody,
} from "../../../shared/src/sport";
import type { EntelechyDb } from "./db";
import { write } from "./write";

export interface SportStore extends SportData {
  /** Entered results plus those taken from the workout log: what radars and personal bests should use. */
  allResults: SportResult[];
}

export async function loadSport(db: EntelechyDb): Promise<SportStore> {
  const records = await db.records.where("kind").anyOf(...SPORT_KINDS, "workout.create", "workout.edit", "athlete.delete").toArray();
  const data = foldSport(records);
  return { ...data, allResults: withWorkouts(data, foldAthlete(records).workouts) };
}

const trimTest = (t: TestBody): TestBody => ({ ...t, name: t.name.trim(), ...(t.exercise !== undefined ? { exercise: t.exercise.trim() } : {}) });

/** Add Dan's own test; returns its ID. */
export async function addTest(db: EntelechyDb, test: TestBody, now = Date.now()): Promise<string> {
  const id = newId(now);
  await write(db, "sporttest.set", id, trimTest(test), { now });
  return id;
}

/** Change a test, built-in ones included (say, a floor or target that suits Dan better). Pass the whole test. */
export async function editTest(db: EntelechyDb, id: string, test: TestBody, now = Date.now()): Promise<void> {
  await write(db, "sporttest.set", id, trimTest(test), { now });
}

const cleanResult = (r: ResultBody): ResultBody => ({ testId: r.testId, at: r.at, value: r.value, ...(r.note?.trim() ? { note: r.note.trim() } : {}) });

export async function logResult(db: EntelechyDb, result: ResultBody, now = Date.now()): Promise<string> {
  const id = newId(now);
  await write(db, "result.create", id, cleanResult(result), { now });
  return id;
}

export async function editResult(db: EntelechyDb, id: string, result: ResultBody, now = Date.now()): Promise<void> {
  await write(db, "result.edit", id, cleanResult(result), { now });
}

const cleanMatch = (m: MatchBody): MatchBody => ({
  at: m.at,
  opponent: m.opponent.trim(),
  ...(m.scoreFor !== undefined && m.scoreAgainst !== undefined ? { scoreFor: m.scoreFor, scoreAgainst: m.scoreAgainst } : {}),
  minutes: m.minutes,
  goals: m.goals,
  assists: m.assists,
  ...(m.position?.trim() ? { position: m.position.trim() } : {}),
  ...(m.rating !== undefined ? { rating: m.rating } : {}),
  ...(m.note?.trim() ? { note: m.note.trim() } : {}),
});

export async function logMatch(db: EntelechyDb, match: MatchBody, now = Date.now()): Promise<string> {
  const id = newId(now);
  await write(db, "match.create", id, cleanMatch(match), { now });
  return id;
}

export async function editMatch(db: EntelechyDb, id: string, match: MatchBody, now = Date.now()): Promise<void> {
  await write(db, "match.edit", id, cleanMatch(match), { now });
}

/** Save a tactics board (new when `id` is left out); returns its ID. */
export async function saveBoard(db: EntelechyDb, board: BoardBody, id?: string, now = Date.now()): Promise<string> {
  const ref = id ?? newId(now);
  await write(db, "board.set", ref, { name: board.name.trim(), pitch: board.pitch, tokens: board.tokens.map((t) => ({ side: t.side, x: t.x, y: t.y, ...(t.label?.trim() ? { label: t.label.trim() } : {}) })) }, { now });
  return ref;
}

const cleanRecovery = (r: RecoveryBody): RecoveryBody => ({
  on: r.on, ...(r.soreness !== undefined ? { soreness: r.soreness } : {}), ...(r.energy !== undefined ? { energy: r.energy } : {}), note: r.note.trim(),
});

export async function addRecovery(db: EntelechyDb, entry: RecoveryBody, now = Date.now()): Promise<string> {
  const id = newId(now);
  await write(db, "recovery.create", id, cleanRecovery(entry), { now });
  return id;
}

export async function editRecovery(db: EntelechyDb, id: string, entry: RecoveryBody, now = Date.now()): Promise<void> {
  await write(db, "recovery.edit", id, cleanRecovery(entry), { now });
}

/** Hide a test, or remove a result, match, board or recovery note. */
export async function deleteSport(db: EntelechyDb, id: string, now = Date.now()): Promise<void> {
  await write(db, "sport.delete", id, {}, { now });
}
