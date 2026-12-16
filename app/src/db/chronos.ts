/** Chronos storage: planned blocks (R10, D-050). */
import { foldBlocks, type BlockBody, type BlockView } from "../../../shared/src/chronos";
import type { EntelechyDb } from "./db";
import { write } from "./write";

export async function loadBlocks(db: EntelechyDb): Promise<BlockView[]> {
  return foldBlocks(await db.records.where("kind").anyOf("block.create", "block.edit", "block.delete").toArray());
}

/** `id` is made by the caller, so the Google draft link can carry it before the write finishes. */
export async function createBlock(db: EntelechyDb, id: string, body: BlockBody, now = Date.now()): Promise<void> {
  await write(db, "block.create", id, body, { now });
}

export async function deleteBlock(db: EntelechyDb, id: string, now = Date.now()): Promise<void> {
  await write(db, "block.delete", id, {}, { now });
}
