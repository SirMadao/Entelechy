/** Chronos storage: planned blocks and Dan's own activities (R10, D-050). */
import { foldActivities, foldBlocks, type ActivityBody, type ActivityList, type BlockBody, type BlockView } from "../../../shared/src/chronos";
import { newId } from "../../../shared/src/ids";
import type { EntelechyDb } from "./db";
import { write } from "./write";

export async function loadBlocks(db: EntelechyDb): Promise<BlockView[]> {
  return foldBlocks(await db.records.where("kind").anyOf("block.create", "block.edit", "block.delete").toArray());
}

export async function loadActivities(db: EntelechyDb): Promise<ActivityList> {
  return foldActivities(await db.records.where("kind").anyOf("activity.create", "activity.edit", "activity.delete").toArray());
}

/** `id` is made by the caller, so the Google draft link can carry it before the write finishes. */
export async function createBlock(db: EntelechyDb, id: string, body: BlockBody, now = Date.now()): Promise<void> {
  await write(db, "block.create", id, body, { now });
}

export async function deleteBlock(db: EntelechyDb, id: string, now = Date.now()): Promise<void> {
  await write(db, "block.delete", id, {}, { now });
}

export async function createActivity(db: EntelechyDb, body: ActivityBody, now = Date.now()): Promise<string> {
  const id = newId(now);
  await write(db, "activity.create", id, body, { now });
  return id;
}

export async function deleteActivity(db: EntelechyDb, id: string, now = Date.now()): Promise<void> {
  await write(db, "activity.delete", id, {}, { now });
}

export async function editBlock(db: EntelechyDb, id: string, body: BlockBody, now = Date.now()): Promise<void> {
  await write(db, "block.edit", id, body, { now });
}

export async function editActivity(db: EntelechyDb, id: string, body: ActivityBody, now = Date.now()): Promise<void> {
  await write(db, "activity.edit", id, body, { now });
}

