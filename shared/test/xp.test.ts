import { describe, expect, it } from "vitest";
import { focusXp, levelCost, levelFor, plansKept, totalXp, xpTotals } from "../src/xp";

const T = Date.UTC(2027, 3, 14, 9);
const session = (id: string, from: number, mins: number, confirmed = false) => ({
  id, confirmed, events: [{ type: "start" as const, at: from }, { type: "finish" as const, at: from + mins * 60_000 }],
});

describe("levels", () => {
  it("follows Euly's curve: level 2 at 120 XP, level 3 at 426", () => {
    expect(levelCost(1)).toBe(120);
    expect(levelCost(2)).toBe(306);
    expect([0, 119, 120, 425, 426].map((x) => { const l = levelFor(x); return [l.level, l.into]; }))
      .toEqual([[1, 0], [1, 119], [2, 0], [2, 305], [3, 0]]);
  });
  it("rejects nonsense", () => {
    expect(() => levelFor(-1)).toThrow();
    expect(() => levelFor(NaN)).toThrow();
  });
});

describe("focus XP", () => {
  it("is one per whole minute, and overlapping time counts once", () => {
    const xp = focusXp([session("a", T, 50.9), session("b", T + 30 * 60_000, 40)]);
    expect(xp.get("a")).toBe(50);
    expect(xp.get("b")).toBe(19); // only the 19.1 minutes after "a" ends are its own
    expect(totalXp([session("a", T, 60)])).toBe(60);
  });
  it("holds back a session over 3 hours until it is confirmed", () => {
    expect(totalXp([session("long", T, 200)])).toBe(0);
    expect(totalXp([session("long", T, 200, true)])).toBe(200);
  });
});

describe("paper and plan awards (D-053)", () => {
  const paper = { deleted: false, parts: [{ label: "1a" }, { label: "1b" }] };
  const papers = new Map([["p", paper]]);
  it("awards a whole logged paper only, and takes it back when deleted", () => {
    const whole = { id: "a", paperId: "p", deleted: false, marks: { "1a": 3, "1b": 0 } };
    const skipped = { id: "b", paperId: "p", deleted: false, marks: { "1a": 3, "1b": "skip" as const } };
    const partial = { id: "c", paperId: "p", deleted: false, marks: { "1a": 3 } };
    expect(xpTotals([], papers, [whole, skipped, partial], []).papers).toBe(50);
    expect(xpTotals([], papers, [{ ...whole, deleted: true }], []).papers).toBe(0);
    expect(xpTotals([], new Map([["p", { ...paper, deleted: true }]]), [whole], []).papers).toBe(0);
  });
  it("gives +10 when focus fills at least 80% of a planned block", () => {
    const block = { id: "k", start: T, end: T + 60 * 60_000 };
    expect(plansKept([session("s", T + 12 * 60_000, 60)], [block])).toEqual(["k"]); // 48 of 60 min
    expect(plansKept([session("s", T + 13 * 60_000, 60)], [block])).toEqual([]);
    expect(xpTotals([session("s", T, 60)], papers, [], [block])).toEqual({ focus: 60, papers: 0, plans: 10, total: 70 });
  });
});
