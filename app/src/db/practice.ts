/** Practice list storage (R10, D-022). */
import { newId } from "../../../shared/src/ids";
import { foldPractice, type PracticeBody, type PracticeItem } from "../../../shared/src/practice";
import type { EntelechyDb } from "./db";
import { write } from "./write";

export async function loadPractice(db: EntelechyDb): Promise<PracticeItem[]> {
  return foldPractice(await db.records.where("kind").anyOf("practice.create", "practice.edit", "practice.delete").toArray());
}

export async function createPracticeItem(db: EntelechyDb, body: PracticeBody, now = Date.now()): Promise<string> {
  const id = newId(now);
  await write(db, "practice.create", id, { ...body, title: body.title.trim() }, { now });
  return id;
}

export async function editPracticeItem(db: EntelechyDb, id: string, body: PracticeBody, now = Date.now()): Promise<void> {
  await write(db, "practice.edit", id, { ...body, title: body.title.trim() }, { now });
}

export async function deletePracticeItem(db: EntelechyDb, id: string, now = Date.now()): Promise<void> {
  await write(db, "practice.delete", id, {}, { now });
}
