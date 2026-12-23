/** Sleep Dan logs, and what the iPhone sends (D-084, D-086). */
import { foldHealth, HEALTH_KINDS, sleeping, type Health } from "../../../shared/src/health";
import { newId } from "../../../shared/src/ids";
import type { Span } from "../../../shared/src/timer";
import type { EntelechyDb } from "./db";
import { write } from "./write";

export const loadHealth = async (db: EntelechyDb): Promise<Health> => foldHealth(await db.records.where("kind").anyOf([...HEALTH_KINDS]).toArray());

/** Whole minutes, so the length always matches the two times shown. */
const minute = (at: number) => Math.floor(at / 60_000) * 60_000;

/** Going to sleep. A second tap, or a tap on another device, changes nothing. */
export async function fallAsleep(db: EntelechyDb, now = Date.now()): Promise<void> {
  if (sleeping(await loadHealth(db))) return;
  await write(db, "sleep.log", newId(now), { from: minute(now), to: null }, { now });
}

/** Awake. Under a minute was a slip of the finger, so nothing is kept. */
export async function wakeUp(db: EntelechyDb, now = Date.now()): Promise<void> {
  const open = sleeping(await loadHealth(db));
  if (!open) return;
  if (minute(now) <= open.from) return deleteSleep(db, open.id, now);
  await write(db, "sleep.log", open.id, { from: open.from, to: minute(now) }, { now });
}

/** Adds a sleep Dan forgot to tap, or corrects one. */
export async function saveSleep(db: EntelechyDb, id: string | null, { from, to }: Span, now = Date.now()): Promise<void> {
  if (to > now) throw new Error("That wake time hasn’t happened yet.");
  const clash = (await loadHealth(db)).log.some((s) => s.id !== id && from < (s.to ?? s.from + 1) && s.from < to);
  if (clash) throw new Error("That overlaps another sleep. Edit or delete that one first.");
  await write(db, "sleep.log", id ?? newId(now), { from, to }, { now });
}

export async function deleteSleep(db: EntelechyDb, id: string, now = Date.now()): Promise<void> {
  await write(db, "sleep.delete", id, {}, { now });
}
