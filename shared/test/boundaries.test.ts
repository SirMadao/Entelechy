import { describe, expect, it } from "vitest";
import { BOUNDARIES, paperGrade, summerYear } from "../src/academy/boundaries";
import type { AttemptView, PaperView } from "../src/academy/papers";
import { subject } from "../src/academy/subjects";

/** The boards' own whole-subject boundaries out of 300, A* to E, from the same series' documents. */
const TOTALS: Record<string, Record<string, number[]>> = {
  "aqa-7357": {
    "2022": [220, 171, 138, 106, 74, 42], "2023": [248, 201, 163, 125, 87, 49], "2024": [259, 222, 184, 147, 110, 73],
    "2025": [260, 221, 183, 145, 108, 71], "2026": [260, 219, 182, 145, 108, 72],
  },
  "edexcel-9fm0": {
    "2022": [238, 197, 159, 121, 83, 45], "2023": [229, 193, 161, 130, 99, 68], "2024": [254, 225, 191, 157, 123, 89],
    "2025": [262, 233, 197, 161, 126, 91], "2026": [264, 236, 200, 165, 130, 95],
  },
};

describe("grade boundaries", () => {
  it("add up to the boards' subject totals, give or take their rounding", () => {
    for (const [id, years] of Object.entries(TOTALS)) for (const [year, totals] of Object.entries(years)) {
      const papers = Object.values(BOUNDARIES[id]![year]!);
      totals.forEach((t, i) => expect(Math.abs(papers.reduce((s, row) => s + row[i]!, 0) - t), `${id} ${year} ${i}`).toBeLessThanOrEqual(3));
    }
  });

  it("cover every paper of every subject, falling from A* to E and within the paper's marks", () => {
    for (const [id, years] of Object.entries(BOUNDARIES)) for (const papers of Object.values(years)) {
      expect(Object.keys(papers)).toEqual(Object.keys(subject(id)!.components));
      for (const [c, row] of Object.entries(papers)) {
        expect(row[0]).toBeLessThan(subject(id)!.components[c]!.marks!);
        expect([...row].sort((a, b) => b - a)).toEqual([...row]);
      }
    }
  });

  it("reads a summer series however it is typed, and nothing else", () => {
    for (const s of ["June 2023", "june 23", "Jun 2023", "2023", "Summer 2023", "2023 June"]) expect(summerYear(s), s).toBe("2023");
    for (const s of ["23", "Nov 2021", "Mock 2023", "Sample", "June 2023 mock", ""]) expect(summerYear(s), s).toBeNull();
  });

  const paper = { id: "p", subject: "aqa-7357", component: "P1", series: "June 2023", createdAt: 0, deleted: false, parts: [{ label: "1", marks: 60, topics: ["H5"] }, { label: "2", marks: 40, topics: ["H5"] }] } as PaperView;
  const sat = (a: number | "skip", b: number) => ({ id: "a", paperId: "p", condition: "timed", satOn: "2027-01-08", createdAt: 0, marksAt: 1, marks: { "1": a, "2": b }, mistakes: {}, deleted: false }) as AttemptView;
  it("says the standard reached and the marks to the next grade", () => {
    expect(paperGrade(paper, sat(50, 32), 100)).toEqual({ grade: "A*", next: null, year: "2023" });
    expect(paperGrade(paper, sat(50, 31), 100)).toEqual({ grade: "A", next: { grade: "A*", marks: 1 }, year: "2023" });
    expect(paperGrade(paper, sat(10, 4), 100)).toEqual({ grade: null, next: { grade: "E", marks: 1 }, year: "2023" });
  });
  it("says nothing for a skipped part, a partly mapped paper or a year without figures", () => {
    expect(paperGrade(paper, sat("skip", 32), 100)).toBeNull();
    expect(paperGrade({ ...paper, parts: paper.parts.slice(0, 1) }, sat(50, 32), 100)).toBeNull();
    expect(paperGrade({ ...paper, series: "June 2019" }, sat(50, 32), 100)).toBeNull();
  });
});
