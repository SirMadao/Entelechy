import { describe, expect, it } from "vitest";
import { newId } from "../src/ids";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../src/records";
import { foldAttempts, foldPapers } from "../src/academy/papers";
import { foldRedos, redoList, type RedoResult } from "../src/academy/redo";
import { EXAM_DEFAULTS } from "../src/academy/revision";

const DEVICE = newId(1_800_000_000_000);
let clock = 1_800_000_000_000;
function rec<K extends RecordKind>(kind: K, ref: string, body: RecordBodies[K]): EntRecord<K> {
  clock += 1000;
  return { id: newId(clock), kind, ref, deviceId: DEVICE, createdAt: clock, body };
}

/** One AQA P1 sitting: 1 full marks, 2a lost 1, 2b lost 3, 3 skipped, 4 a slip. */
function sat(recs: EntRecord[], satOn: string | null, paperId = newId(clock += 1000)) {
  if (!recs.some((r) => r.ref === paperId)) {
    recs.push(rec("paper.create", paperId, { subject: "aqa-7357", component: "P1", series: "June 2023", parts: ["1", "2a", "2b", "3", "4"].map((label) => ({ label, marks: 4, topics: ["H5"] })) }));
  }
  const a = newId(clock += 1000);
  recs.push(rec("attempt.create", a, { paperId, condition: "timed", satOn }));
  recs.push(rec("attempt.marks", a, { marks: { "1": 4, "2a": 3, "2b": 1, "3": "skip", "4": 2 }, mistakes: { "4": "slip" } }));
  return { paperId, a };
}
const list = (recs: EntRecord[], today: string, exams = EXAM_DEFAULTS) =>
  redoList(foldPapers(recs), foldAttempts(recs), foldRedos(recs), exams, today).map((i) => `${i.part} ${i.due}`);
const answer = (recs: EntRecord[], attemptId: string, part: string, result: RedoResult, on: string) => {
  const id = newId(clock += 1000);
  recs.push(rec("redo.done", id, { attemptId, part, result, on }));
  return id;
};

describe("redo", () => {
  it("brings back questions that lost marks a week later, most marks lost first, without slips or skips", () => {
    const recs: EntRecord[] = [];
    sat(recs, "2027-01-08");
    expect(list(recs, "2027-01-08")).toEqual(["2b 2027-01-15", "2a 2027-01-15"]);
  });

  it("waits three weeks after a right answer, and is done after two", () => {
    const recs: EntRecord[] = [];
    const { a } = sat(recs, "2027-01-08");
    answer(recs, a, "2b", "right", "2027-01-16");
    expect(list(recs, "2027-01-16")).toEqual(["2a 2027-01-15", "2b 2027-02-06"]);
    answer(recs, a, "2b", "right", "2027-02-06");
    expect(list(recs, "2027-02-06")).toEqual(["2a 2027-01-15"]);
  });

  it("starts again after a wrong answer, can be left out, and can be undone", () => {
    const recs: EntRecord[] = [];
    const { a } = sat(recs, "2027-01-08");
    answer(recs, a, "2b", "right", "2027-01-15");
    answer(recs, a, "2b", "wrong", "2027-02-05");
    answer(recs, a, "2b", "right", "2027-02-12");
    expect(list(recs, "2027-02-12")).toContain("2b 2027-03-05");
    const id = answer(recs, a, "2a", "drop", "2027-02-12");
    expect(list(recs, "2027-02-12")).toHaveLength(1);
    recs.push(rec("redo.delete", id, {}));
    expect(list(recs, "2027-02-12")).toHaveLength(2);
  });

  it("follows the latest sitting only, and leaves out undated and deleted papers", () => {
    const recs: EntRecord[] = [];
    const first = sat(recs, "2027-01-08");
    sat(recs, "2027-03-01", first.paperId);
    expect(list(recs, "2027-03-01")).toEqual(["2b 2027-03-08", "2a 2027-03-08"]);
    recs.push(rec("paper.delete", first.paperId, {}));
    sat(recs, null);
    expect(list(recs, "2027-03-01")).toEqual([]);
  });

  it("is ready three days before the exam, never the same day, and stops once the exam comes", () => {
    const recs: EntRecord[] = [];
    const { a } = sat(recs, "2027-05-20"); // Paper 1 is on 26 May
    expect(list(recs, "2027-05-20")).toEqual(["2b 2027-05-23", "2a 2027-05-23"]);
    answer(recs, a, "2b", "right", "2027-05-24");
    expect(list(recs, "2027-05-24")).toContain("2b 2027-05-25");
    expect(list(recs, "2027-05-26")).toEqual([]);
  });

  it("refuses broken records", () => {
    const good = { attemptId: newId(clock), part: "2b", result: "right" as const, on: "2027-01-15" };
    expect(validateRecord(rec("redo.done", newId(clock), good)).ok).toBe(true);
    expect(validateRecord(rec("redo.done", newId(clock), { ...good, result: "maybe" as "right" })).ok).toBe(false);
    expect(validateRecord(rec("redo.done", newId(clock), { ...good, part: "x" })).ok).toBe(false);
    expect(validateRecord(rec("redo.done", newId(clock), { ...good, on: "soon" })).ok).toBe(false);
    expect(validateRecord(rec("redo.done", newId(clock), { ...good, note: "a" } as typeof good)).ok).toBe(false);
  });
});
