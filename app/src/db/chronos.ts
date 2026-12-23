/** Chronos storage: planned blocks and Dan's own activities (R10, D-050). */
import { foldActivities, foldBlocks, type ActivityBody, type ActivityList, type BlockBody, type BlockView } from "../../../shared/src/chronos";
import { foldTemplate, missingActivities, parseWeekFile, resolveWeek, type Slot } from "../../../shared/src/week-template";
import { newId } from "../../../shared/src/ids";
import type { EntelechyDb } from "./db";
import { write } from "./write";

export async function loadBlocks(db: EntelechyDb): Promise<BlockView[]> {
  return foldBlocks(await db.records.where("kind").anyOf("block.create", "block.edit", "block.delete", "activity.create", "activity.edit").toArray());
}

export async function loadActivities(db: EntelechyDb): Promise<ActivityList> {
  return foldActivities(await db.records.where("kind").anyOf("activity.create", "activity.edit", "activity.delete").toArray());
}

/** `id` is made by the caller, so the new block can be selected straight away. */
export async function createBlock(db: EntelechyDb, id: string, body: BlockBody, now = Date.now()): Promise<void> {
  await write(db, "block.create", id, body, { now });
}

/** Several blocks at once, such as a copied routine: all are saved, or none. */
export async function createBlocks(db: EntelechyDb, blocks: readonly { id: string; body: BlockBody }[], now = Date.now()): Promise<void> {
  await db.transaction("rw", db.records, db.outbox, db.meta, async () => {
    for (const b of blocks) await createBlock(db, b.id, b.body, now);
  });
}

export async function deleteBlocks(db: EntelechyDb, ids: readonly string[], now = Date.now()): Promise<void> {
  await db.transaction("rw", db.records, db.outbox, db.meta, async () => {
    for (const id of ids) await deleteBlock(db, id, now);
  });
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


export async function loadTemplate(db: EntelechyDb): Promise<Slot[][]> {
  return foldTemplate(await db.records.where("kind").anyOf("template.day", "activity.create", "activity.edit").toArray());
}

/** Saves one weekday of the weekly routine (D-068). */
export async function saveTemplateDay(db: EntelechyDb, dow: number, slots: Slot[], now = Date.now()): Promise<void> {
  await write(db, "template.day", newId(now), { dow, slots }, { now });
}

/** Loads a routine file: makes the activities it needs, then saves its days. Days not in the file stay as they were. */
export async function importWeek(db: EntelechyDb, text: string, fileName?: string, now = Date.now()): Promise<number> {
  const file = parseWeekFile(text, fileName);
  return db.transaction("rw", db.records, db.outbox, db.meta, async () => {
    for (const a of missingActivities(file, (await loadActivities(db)).all)) await createActivity(db, a, now);
    const acts = await loadActivities(db);
    const days = resolveWeek(file, acts.active, acts.all);
    for (const d of days) await saveTemplateDay(db, d.dow, d.slots, now);
    for (const t of file.tracks) await write(db, "track.set", t.id, t.body, { now });
    return days.length;
  });
}
