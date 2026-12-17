import { describe, expect, it } from "vitest";
import { newId } from "../src/ids";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../src/records";
import { foldAttempts, foldPapers } from "../src/academy/papers";
import { lostParts, mistakeSummary } from "../src/academy/mistakes";

const DEVICE = newId(1_800_000_000_000);
let clock = 1_800_000_000_000;
function rec<K extends RecordKind>(kind: K, ref: string, body: RecordBodies[K]): EntRecord<K> {
  clock += 1000;
  return { id: newId(clock), kind, ref, deviceId: DEVICE, createdAt: clock, body };
}
const parts = [
  { label: "1", marks: 5, topics: ["H5"] },
  { label: "2a", marks: 3, topics: ["C2"] },
  { label: "2b", marks: 4, topics: ["B10"] },
  { label: "3", marks: 6, topics: ["H5"] },
];
function paper(recs: EntRecord[], subject = "aqa-7357", component = "P1") {
  const id = newId(clock);
  recs.push(rec("paper.create", id, { subject, component, series: "June 2023", parts: subject === "aqa-7357" ? parts : [{ label: "1", marks: 8, topics: ["1.1.1"] }] }));
  return id;
}
function sit(recs: EntRecord[], paperId: string) {
  const id = newId(clock);
  recs.push(rec("attempt.create", id, { paperId, condition: "timed", satOn: "2027-01-10" }));
  return id;
}

describe("mistake types", () => {
  it("accepts the four types and null to clear, and refuses others", () => {
    const a = newId(clock);
    for (const t of ["slip", "method", "knowledge", "time"] as const) {
      expect(validateRecord(rec("attempt.marks", a, { marks: { "1": 2 }, mistakes: { "1": t } })).ok).toBe(true);
    }
    expect(validateRecord(rec("attempt.marks", a, { marks: {}, mistakes: { "1": null } })).ok).toBe(true);
    expect(validateRecord(rec("attempt.marks", a, { marks: {}, mistakes: { "1": "luck" as "slip" } })).ok).toBe(false);
    expect(validateRecord(rec("attempt.marks", a, { marks: {}, mistakes: { "x1": "slip" } })).ok).toBe(false);
  });

  it("keeps the latest type per part, and null clears it", () => {
    const recs: EntRecord[] = [];
    const p = paper(recs);
    const a = sit(recs, p);
    recs.push(rec("attempt.marks", a, { marks: { "1": 3, "2a": 1 }, mistakes: { "1": "slip", "2a": "time" } }));
    recs.push(rec("attempt.marks", a, { marks: {}, mistakes: { "1": "method", "2a": null } }));
    const [attempt] = foldAttempts(recs);
    expect(attempt!.mistakes).toEqual({ "1": "method" });
    expect(lostParts(foldPapers(recs)[0]!, attempt!)).toEqual([
      { label: "1", lost: 2, type: "method" },
      { label: "2a", lost: 2, type: null },
    ]);
  });

  it("sums lost marks by type, worst first, ignoring full marks, skips, deleted sittings and other subjects", () => {
    const recs: EntRecord[] = [];
    const p = paper(recs);
    const a1 = sit(recs, p);
    // 1: lost 2 slip; 2a: lost 3 knowledge; 2b: full marks but tagged (ignored); 3: lost 1 untagged.
    recs.push(rec("attempt.marks", a1, { marks: { "1": 3, "2a": 0, "2b": 4, "3": 5 }, mistakes: { "1": "slip", "2a": "knowledge", "2b": "time" } }));
    const a2 = sit(recs, p);
    // 1: lost 1 slip; 2a skipped and tagged (ignored); 3: lost 6 time.
    recs.push(rec("attempt.marks", a2, { marks: { "1": 4, "2a": "skip", "3": 0 }, mistakes: { "1": "slip", "2a": "method", "3": "time" } }));
    const gone = sit(recs, p);
    recs.push(rec("attempt.marks", gone, { marks: { "1": 0 }, mistakes: { "1": "method" } }));
    recs.push(rec("attempt.delete", gone, {}));
    const other = paper(recs, "ocr-h446", "P1");
    const a3 = sit(recs, other);
    recs.push(rec("attempt.marks", a3, { marks: { "1": 0 }, mistakes: { "1": "method" } }));

    const papers = foldPapers(recs);
    const attempts = foldAttempts(recs);
    const s = mistakeSummary(papers, attempts, { subject: "aqa-7357" });
    expect(s.rows.map((r) => [r.type, r.marks, r.parts])).toEqual([["time", 6, 1], ["slip", 3, 2], ["knowledge", 3, 1]]);
    expect(s.rows[0]!.share).toBeCloseTo(0.5);
    expect(s.untagged).toEqual({ marks: 1, parts: 1 });
    expect(s.lost).toBe(13);
    expect(s.worst).toBe("time");

    const all = mistakeSummary(papers, attempts);
    expect(all.worst).toBe("method");
    expect(all.lost).toBe(21);
  });

  it("is empty with nothing lost", () => {
    expect(mistakeSummary([], [])).toEqual({ rows: [], untagged: { marks: 0, parts: 0 }, lost: 0, worst: null });
  });
});
