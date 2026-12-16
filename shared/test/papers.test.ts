import { describe, expect, it } from "vitest";
import { newId } from "../src/ids";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../src/records";
import { attemptTotal, foldAttempts, foldPapers, rankingInputs } from "../src/academy/papers";

const DEVICE = newId(1_800_000_000_000);
let clock = 1_800_000_000_000;
function rec<K extends RecordKind>(kind: K, ref: string, body: RecordBodies[K]): EntRecord<K> {
  clock += 1000;
  return { id: newId(clock), kind, ref, deviceId: DEVICE, createdAt: clock, body };
}
const paperBody = (parts = [{ label: "1", marks: 5, topics: ["H5"] }, { label: "2a", marks: 3, topics: ["C2", "B10"] }]) => ({
  subject: "aqa-7357",
  component: "P1",
  series: "June 2023",
  parts,
});

describe("paper and attempt records", () => {
  it("accepts a mapped paper and refuses bad ones", () => {
    const id = newId(clock);
    expect(validateRecord(rec("paper.create", id, paperBody())).ok).toBe(true);
    const bad = (parts: unknown, extra: Record<string, unknown> = {}) =>
      validateRecord({ ...rec("paper.create", id, paperBody()), body: { ...paperBody(), parts, ...extra } });
    expect(bad([{ label: "1", marks: 5, topics: ["J1"] }])).toEqual({ ok: false, problem: "topic not on this paper" }); // vectors: Paper 2 only
    expect(bad([{ label: "1", marks: 5, topics: ["H5", "H6", "H7"] }])).toEqual({ ok: false, problem: "bad part topics" });
    expect(bad([{ label: "1", marks: 0, topics: ["H5"] }])).toEqual({ ok: false, problem: "bad part marks" });
    expect(bad([{ label: "1", marks: 2, topics: ["H5"] }, { label: "1", marks: 2, topics: ["H5"] }])).toEqual({ ok: false, problem: "bad part label" });
    expect(bad([])).toEqual({ ok: false, problem: "bad parts" });
    expect(bad(paperBody().parts, { component: "P9" })).toEqual({ ok: false, problem: "unknown component" });
    expect(bad(paperBody().parts, { secret: 1 })).toEqual({ ok: false, problem: "unexpected field" });
  });

  it("accepts attempts and marks, with skips and mistake types", () => {
    const a = newId(clock);
    expect(validateRecord(rec("attempt.create", a, { paperId: newId(clock), condition: "timed", satOn: "2027-01-10" })).ok).toBe(true);
    expect(validateRecord(rec("attempt.create", a, { paperId: newId(clock), condition: "untimed", satOn: null })).ok).toBe(true);
    expect(validateRecord(rec("attempt.create", a, { paperId: newId(clock), condition: "sleepy" as "timed", satOn: null })).ok).toBe(false);
    expect(validateRecord(rec("attempt.marks", a, { marks: { "1": 4, "2a": "skip" }, mistakes: { "1": "slip" } })).ok).toBe(true);
    expect(validateRecord(rec("attempt.marks", a, { marks: { "1": -1 } })).ok).toBe(false);
    expect(validateRecord(rec("attempt.marks", a, { marks: { "1": 2.5 } })).ok).toBe(false);
    expect(validateRecord(rec("attempt.marks", a, { marks: { "1": 2 }, mistakes: { "1": "bad luck" as "slip" } })).ok).toBe(false);
  });
});

describe("working out papers and attempts", () => {
  it("takes the latest edit, keeps subject and component, and hides deleted papers", () => {
    const p = newId(clock);
    const recs: EntRecord[] = [rec("paper.create", p, paperBody())];
    recs.push(rec("paper.edit", p, { ...paperBody([{ label: "1", marks: 6, topics: ["H5"] }]), series: "June 2023 (corrected)", component: "P2" }));
    let [paper] = foldPapers(recs);
    expect(paper!.series).toBe("June 2023 (corrected)");
    expect(paper!.component).toBe("P1");
    expect(paper!.parts).toEqual([{ label: "1", marks: 6, topics: ["H5"] }]);
    recs.push(rec("paper.delete", p, {}));
    [paper] = foldPapers(recs);
    expect(paper!.deleted).toBe(true);
  });

  it("totals an attempt: latest mark per part wins, skips left out, marks capped by the mapping", () => {
    const p = newId(clock);
    const a = newId(clock);
    const recs: EntRecord[] = [
      rec("paper.create", p, paperBody()),
      rec("attempt.create", a, { paperId: p, condition: "timed", satOn: "2027-01-10" }),
      rec("attempt.marks", a, { marks: { "1": 2 } }),
    ];
    const total = () => attemptTotal(foldPapers(recs)[0]!, foldAttempts(recs)[0]!);
    expect(total()).toMatchObject({ scored: 2, available: 5, paperMarks: 8, complete: false, fullyLogged: false });
    recs.push(rec("attempt.marks", a, { marks: { "1": 4, "2a": "skip" } }));
    expect(total()).toMatchObject({ scored: 4, available: 5, skipped: 1, complete: true, fullyLogged: false });
    recs.push(rec("attempt.marks", a, { marks: { "2a": 3 } }));
    expect(total()).toMatchObject({ scored: 7, available: 8, complete: true, fullyLogged: true });
    // The mapping is corrected to fewer marks: the stored 3 is capped at 2.
    recs.push(rec("paper.edit", p, paperBody([{ label: "1", marks: 5, topics: ["H5"] }, { label: "2a", marks: 2, topics: ["C2"] }])));
    expect(total()).toMatchObject({ scored: 6, available: 7 });
  });

  it("feeds the ranking only live papers and attempts", () => {
    const p = newId(clock);
    const a1 = newId(clock + 1);
    const a2 = newId(clock + 2);
    const recs: EntRecord[] = [
      rec("paper.create", p, paperBody()),
      rec("attempt.create", a1, { paperId: p, condition: "timed", satOn: "2027-01-10" }),
      rec("attempt.marks", a1, { marks: { "1": 1, "2a": "skip" } }),
      rec("attempt.create", a2, { paperId: p, condition: "help", satOn: null }),
      rec("attempt.delete", a2, {}),
    ];
    const inputs = rankingInputs("aqa-7357", foldPapers(recs), foldAttempts(recs));
    expect(inputs.papers).toHaveLength(1);
    expect(inputs.papers[0]!.name).toBe("AQA Maths P1 · June 2023");
    expect(inputs.attempts).toEqual([{ id: a1, paperId: p, date: "2027-01-10", condition: "timed", results: { "1": 1, "2a": "skip" } }]);
  });
});
