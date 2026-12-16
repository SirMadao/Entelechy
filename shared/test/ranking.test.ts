/** The worked examples in research/R9-academy.md, ported from the R9 prototype's checks. */
import { describe, expect, it } from "vitest";
import { attemptWeight, rank, RANKING_DEFAULTS, type RankAttempt, type RankPaper } from "../src/academy/ranking";
import { AQA_MATHS_7357 as spec } from "../src/academy/spec-aqa-7357";

const TODAY = "2027-01-15";
const part = (label: string, marks: number, topics: string[]) => ({ label, marks, topics });
const near = (a: number | null, b: number) => expect(Math.abs((a ?? NaN) - b)).toBeLessThan(0.006);

describe("R9 worked examples", () => {
  it("example 1: four timed Paper 1s sat today", () => {
    const papers: RankPaper[] = ["X1", "X2", "X3", "X4"].map((id, i) => {
      const parts = [part("1", 10, ["H5"]), part("4", 10, ["C2"])];
      if (i < 2) parts.push(part("2", 4, ["B10"]));
      if (i === 0) parts.push(part("3", 4, ["E2"]));
      return { id, component: "P1", name: id, parts };
    });
    const h5 = [4, 5, 4, 5];
    const attempts: RankAttempt[] = papers.map((p, i) => {
      const r: Record<string, number> = { "1": h5[i]!, "4": 9 };
      if (i < 2) r["2"] = 1;
      if (i === 0) r["3"] = 2;
      return { id: `a${i}`, paperId: p.id, date: TODAY, condition: "timed", results: r };
    });
    const r = rank(spec, papers, attempts, TODAY);
    near(r.average, 34 / 92);
    expect(r.ranked.map((x) => x.code)).toEqual(["H5", "B10"]);
    near(r.ranked[0]!.adjustedShare, (22 + (5 * 34) / 92) / 45);
    near(r.ranked[0]!.atStake, (10 * (22 + (5 * 34) / 92)) / 45);
    near(r.ranked[1]!.adjustedShare, (6 + (5 * 34) / 92) / 13);
    near(r.ranked[1]!.atStake, (2 * (6 + (5 * 34) / 92)) / 13);
    expect(r.strong[0]!.code).toBe("C2");
    expect(r.notEnoughEvidence[0]!.code).toBe("E2");
    expect(r.ranked[0]!.label).toBe("weak");
    expect(r.untested).toHaveLength(88 - 4);
  });

  it("example 2: a part split between two topics conserves marks and counts 0.8 as evidence", () => {
    const papers = [{ id: "Y", component: "P1", name: "Y", parts: [part("5", 8, ["H5", "E6"])] }];
    const r = rank(spec, papers, [{ id: "b", paperId: "Y", date: TODAY, condition: "timed", results: { "5": 4 } }], TODAY, { minPapers: 1, minWeightedMarks: 0 });
    for (const x of r.ranked) {
      expect(x.rawAvailable).toBe(4);
      expect(x.rawLost).toBe(2);
      near(x.weightedAvailable, 3.2);
      near(x.weightedLost, 1.6);
      expect(x.estimate).toBe(true);
    }
  });

  it("example 3: repeats and age", () => {
    const papers = [{ id: "Z", component: "P1", name: "Z", parts: [part("1", 10, ["H5"])] }];
    const attempts: RankAttempt[] = [
      { id: "z0", paperId: "Z", date: "2026-11-16", condition: "timed", results: { "1": 3 } },
      { id: "z1", paperId: "Z", date: "2026-12-16", condition: "timed", results: { "1": 6 } },
      { id: "z2", paperId: "Z", date: TODAY, condition: "timed", results: { "1": 8 } },
      { id: "z3", paperId: "Z", date: TODAY, condition: "timed", results: { "1": 9 } },
    ];
    const w = rank(spec, papers, attempts, TODAY).attempts.map((a) => a.weight);
    near(w[0]!, 0.5);
    near(w[1]!, Math.SQRT1_2 * 0.5);
    near(w[2]!, 0.25);
    near(w[3]!, 0.125);
  });

  it("example 4: a skipped part is left out; a part scored 0 counts", () => {
    const papers = [{ id: "W", component: "P1", name: "W", parts: [part("1", 6, ["G4"]), part("2", 6, ["G4"])] }];
    const r = rank(spec, papers, [{ id: "c", paperId: "W", date: TODAY, condition: "timed", results: { "1": 0, "2": "skip" } }], TODAY, { minPapers: 1 });
    expect(r.ranked[0]!.rawAvailable).toBe(6);
    expect(r.ranked[0]!.rawLost).toBe(6);
  });

  it("example 5: an old paper with no date or conditions", () => {
    near(attemptWeight({ date: null, condition: null }, 0, TODAY, RANKING_DEFAULTS).weight, 0.7 * 0.25);
  });
});
