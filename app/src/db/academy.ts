/**
 * Academy storage: papers with their mapping, attempts and marks (R10, D-050).
 * The figures (totals, the ranking) are worked out in shared/src/academy.
 */
import { newId } from "../../../shared/src/ids";
import { foldAttempts, foldPapers, type AttemptView, type PaperView } from "../../../shared/src/academy/papers";
import type { EntRecord, MistakeType, PaperBody, SatCondition } from "../../../shared/src/records";
import type { EntelechyDb } from "./db";
import { write } from "./write";

export interface AcademyData {
  papers: PaperView[];
  attempts: AttemptView[];
}

export async function loadAcademy(db: EntelechyDb): Promise<AcademyData> {
  const records: EntRecord[] = await db.records
    .where("kind")
    .anyOf("paper.create", "paper.edit", "paper.delete", "attempt.create", "attempt.marks", "attempt.delete")
    .toArray();
  return { papers: foldPapers(records), attempts: foldAttempts(records) };
}

export async function createPaper(db: EntelechyDb, body: PaperBody, now = Date.now()): Promise<string> {
  const id = newId(now);
  await write(db, "paper.create", id, body, { now });
  return id;
}

/** Corrects a paper's series or mapping. The whole paper is written again (R10). */
export async function editPaper(db: EntelechyDb, id: string, body: PaperBody, now = Date.now()): Promise<void> {
  await write(db, "paper.edit", id, body, { now });
}

export async function deletePaper(db: EntelechyDb, id: string, now = Date.now()): Promise<void> {
  await write(db, "paper.delete", id, {}, { now });
}

export async function createAttempt(
  db: EntelechyDb,
  a: { paperId: string; condition: SatCondition; satOn: string | null },
  now = Date.now(),
): Promise<string> {
  const id = newId(now);
  await write(db, "attempt.create", id, a, { now });
  return id;
}

export async function saveMarks(
  db: EntelechyDb,
  attemptId: string,
  marks: Record<string, number | "skip">,
  mistakes?: Record<string, MistakeType>,
  now = Date.now(),
): Promise<void> {
  if (Object.keys(marks).length === 0 && !mistakes) return;
  await write(db, "attempt.marks", attemptId, mistakes && Object.keys(mistakes).length ? { marks, mistakes } : { marks }, { now });
}

export async function deleteAttempt(db: EntelechyDb, id: string, now = Date.now()): Promise<void> {
  await write(db, "attempt.delete", id, {}, { now });
}
