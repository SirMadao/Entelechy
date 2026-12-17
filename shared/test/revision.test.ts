import { describe, expect, it } from "vitest";
import { newId } from "../src/ids";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../src/records";
import { rank } from "../src/academy/ranking";
import { foldExams, foldTicks, lastRevised, reviseNext, topicStatus } from "../src/academy/revision";
import { subject } from "../src/academy/subjects";

const DEVICE = newId(1_800_000_000_000);
let clock = 1_800_000_000_000;
function rec<K extends RecordKind>(kind: K, body: RecordBodies[K], ref = newId(clock)): EntRecord<K> {
  clock += 1000;
  return { id: newId(clock), kind, ref, deviceId: DEVICE, createdAt: clock, body };
}
const aqa = subject("aqa-7357")!;
const TODAY = "2027-01-15";

describe("revision ticks and statuses", () => {
  it("validates ticks and exam dates", () => {
    expect(validateRecord(rec("revision.tick", { subject: "aqa-7357", topic: "H5", on: "2027-01-10" })).ok).toBe(true);
    expect(validateRecord(rec("revision.tick", { subject: "aqa-7357", topic: "ZZ9", on: "2027-01-10" })).ok).toBe(false);
    expect(validateRecord(rec("exam.set", { subject: "ocr-h446", component: "P1", day: "2027-06-10", session: "AM" })).ok).toBe(true);
    expect(validateRecord(rec("exam.set", { subject: "ocr-h446", component: "P9", day: null, session: "AM" })).ok).toBe(false);
  });

  it("works out the last revision and the status", () => {
    const t = rec("revision.tick", { subject: "aqa-7357", topic: "H5", on: "2027-01-10" });
    const recs: EntRecord[] = [rec("revision.tick", { subject: "aqa-7357", topic: "H5", on: "2026-12-01" }), t, rec("revision.tick", { subject: "aqa-7357", topic: "B2", on: "2026-12-30" })];
    expect(lastRevised(foldTicks(recs), "aqa-7357")).toEqual({ H5: "2027-01-10", B2: "2026-12-30" });
    recs.push(rec("revision.delete", {}, t.ref));
    expect(lastRevised(foldTicks(recs), "aqa-7357").H5).toBe("2026-12-01");
    expect(topicStatus(undefined, TODAY)).toBe("never");
    expect(topicStatus("2027-01-10", TODAY)).toBe("recent");
    expect(topicStatus("2027-01-05", TODAY)).toBe("ok");
    expect(topicStatus("2027-01-05", TODAY, true)).toBe("stale");
    expect(topicStatus("2026-12-30", TODAY)).toBe("stale");
    expect(topicStatus("2026-12-01", TODAY)).toBe("overdue");
  });

  it("keeps Dan's exam date edits", () => {
    const exams = foldExams([rec("exam.set", { subject: "ocr-h446", component: "P1", day: "2027-06-10", session: "AM" })]);
    expect(exams.find((e) => e.code === "H446/01")?.day).toBe("2027-06-10");
    expect(exams.find((e) => e.code === "9FM0/01")?.day).toBe("2027-05-12");
  });
});

describe("Revise next (D-051)", () => {
  const part = (label: string, marks: number, topics: string[]) => ({ label, marks, topics });
  const papers = ["X1", "X2"].map((id) => ({ id, component: "P1", name: id, parts: [part("1", 10, ["H5"]), part("2", 10, ["B2"])] }));
  const attempts = papers.map((p, i) => ({ id: `a${i}`, paperId: p.id, date: "2027-01-10", condition: "timed" as const, results: { "1": 3, "2": 9 } }));
  const ranking = rank(aqa, papers, attempts, TODAY);

  it("puts marks lost first, then untested topics by time", () => {
    const next = reviseNext(aqa, ranking, { A1: "2026-11-01" }, TODAY, ["P1"], 4);
    expect(next[0]).toMatchObject({ code: "H5", group: "marks" });
    expect(next[0]!.why).toMatch(/^Lost 14 of 20 marks/);
    expect(next[1]).toMatchObject({ code: "B2", group: "marks" });
    // Never-tested, never-revised topics come before overdue ones (D-051).
    expect(next[2]).toMatchObject({ group: "time", status: "never" });
    expect(next.every((n) => n.code !== "A1" || n.status === "overdue")).toBe(true);
  });

  it("marks a topic stale when it lost marks after its last revision", () => {
    const next = reviseNext(aqa, ranking, { H5: "2027-01-05" }, TODAY, ["P1"], 1);
    expect(next[0]).toMatchObject({ code: "H5", status: "stale" });
  });

  it("keeps to one strand when the strand filter is on", () => {
    const mech = reviseNext(aqa, ranking, {}, TODAY, Object.keys(aqa.components), 50, "mech");
    expect(mech.length).toBeGreaterThan(0);
    expect(mech.every((n) => "PQRS".includes(n.code[0]!))).toBe(true);
    // H5 lost marks but is Pure, so the Mechanics list leaves it out.
    expect(mech.some((n) => n.code === "H5")).toBe(false);
    expect(reviseNext(aqa, ranking, {}, TODAY, ["P1"], 50, "pure")[0]).toMatchObject({ code: "H5" });
  });
});
