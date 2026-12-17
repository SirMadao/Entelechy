/**
 * Academy storage: papers with their mapping, attempts and marks (R10, D-050).
 * The figures (totals, the ranking) are worked out in shared/src/academy.
 */
import { newId } from "../../../shared/src/ids";
import { foldAttempts, foldPapers, type AttemptView, type PaperView } from "../../../shared/src/academy/papers";
import { foldExams, foldTicks, type ExamDate, type Tick } from "../../../shared/src/academy/revision";
import type { EntRecord, MistakeType, PaperBody, SatCondition } from "../../../shared/src/records";
import type { EntelechyDb } from "./db";
import { write } from "./write";

export interface AcademyData {
  papers: PaperView[];
  attempts: AttemptView[];
  ticks: Tick[];
  exams: ExamDate[];
}

export async function loadAcademy(db: EntelechyDb): Promise<AcademyData> {
  const records: EntRecord[] = await db.records
    .where("kind")
    .anyOf("paper.create", "paper.edit", "paper.delete", "attempt.create", "attempt.marks", "attempt.delete", "revision.tick", "revision.delete", "exam.set")
    .toArray();
  return { papers: foldPapers(records), attempts: foldAttempts(records), ticks: foldTicks(records), exams: foldExams(records) };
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
  mistakes?: Record<string, MistakeType | null>,
  now = Date.now(),
): Promise<void> {
  if (Object.keys(marks).length === 0 && !(mistakes && Object.keys(mistakes).length)) return;
  await write(db, "attempt.marks", attemptId, mistakes && Object.keys(mistakes).length ? { marks, mistakes } : { marks }, { now });
}

export async function deleteAttempt(db: EntelechyDb, id: string, now = Date.now()): Promise<void> {
  await write(db, "attempt.delete", id, {}, { now });
}

/** Dan revised a topic on a day. */
export async function tickTopic(db: EntelechyDb, subject: string, topic: string, on: string, now = Date.now()): Promise<void> {
  await write(db, "revision.tick", newId(now), { subject, topic, on }, { now });
}

export async function untick(db: EntelechyDb, tickId: string, now = Date.now()): Promise<void> {
  await write(db, "revision.delete", tickId, {}, { now });
}

export async function setExamDate(db: EntelechyDb, e: { subject: string; component: string; day: string | null; session: "AM" | "PM" }, now = Date.now()): Promise<void> {
  await write(db, "exam.set", newId(now), e, { now });
}

/** Writes the ticks from a Sheet import (D-018), one record per topic. */
export async function importTicks(db: EntelechyDb, subject: string, ticks: readonly { topic: string; on: string }[], now = Date.now()): Promise<number> {
  let n = 0;
  for (const t of ticks) {
    await write(db, "revision.tick", newId(now + n), { subject, topic: t.topic, on: t.on }, { now: now + n });
    n++;
  }
  return n;
}
