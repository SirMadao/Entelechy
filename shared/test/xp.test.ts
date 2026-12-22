import { describe, expect, it } from "vitest";
import { focusXp, levelCost, levelFor, liveSession, plansKept, totalXp, xpBetween, xpLedger, xpTotals } from "../src/xp";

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
  it("finds kept plans the same way in a full year as in a single day", () => {
    const DAY = 86_400_000;
    const sessions = [], blocks = [], want: string[] = [];
    for (let d = 0; d < 365; d++) {
      const at = T + d * DAY;
      sessions.push(session(`a${d}`, at, 25), session(`b${d}`, at + 30 * 60_000, d % 2 ? 30 : 10));
      blocks.push({ id: `k${d}`, start: at, end: at + 60 * 60_000 });
      if (d % 2) want.push(`k${d}`); // 55 of 60 minutes; the other days fill only 35
    }
    expect(plansKept([...sessions].reverse(), [...blocks].reverse())).toEqual(want);
    const plans = xpLedger(sessions, new Map(), [], blocks).filter((g) => g.source === "plan");
    expect(plans.map((g) => g.at)).toEqual(want.map((id) => T + Number(id.slice(1)) * DAY + 60 * 60_000));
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
    expect(xpTotals([session("s", T, 60)], papers, [], [block])).toEqual({ focus: 60, papers: 0, plans: 10, quests: 0, athlete: 0, todos: 0, total: 70, held: 0 });
  });
  it("only pays for real plans: not blocks drawn afterwards, and stacked blocks once (review 006, S7)", () => {
    const hour = { start: T, end: T + 60 * 60_000 };
    const s = [session("s", T, 60)];
    expect(plansKept(s, [{ id: "ahead", ...hour, plannedAt: T - 60 * 60_000 }])).toEqual(["ahead"]);
    expect(plansKept(s, [{ id: "atStart", ...hour, plannedAt: T + 10 * 60_000 }])).toEqual(["atStart"]);
    expect(plansKept(s, [{ id: "after", ...hour, plannedAt: T + 61 * 60_000 }])).toEqual([]);
    expect(plansKept(s, [
      { id: "a", ...hour, plannedAt: T - 1 }, { id: "b", ...hour, plannedAt: T - 1 }, { id: "c", ...hour, plannedAt: T - 1 },
    ])).toEqual(["a"]);
  });
});

describe("live sessions, held XP and the ledger", () => {
  const running = (id: string, from: number, events: { type: "start" | "pause" | "resume"; at: number }[] = []) =>
    ({ id, confirmed: false, events: [{ type: "start" as const, at: from }, ...events] });

  it("counts a running session as it goes, up to 3 hours until it is checked", () => {
    expect(liveSession(session("done", T, 10), T + 99)).toBeNull();
    const live = liveSession(running("r", T), T + 25.5 * 60_000)!;
    expect(totalXp([live])).toBe(25);
    expect(totalXp([liveSession(running("r", T), T + 200 * 60_000)!])).toBe(180); // never drops mid-session
    const paused = liveSession(running("p", T, [{ type: "pause", at: T + 10 * 60_000 }]), T + 60 * 60_000)!;
    expect(totalXp([paused])).toBe(10);
  });

  it("reports XP waiting on the 3-hour check, and none once confirmed", () => {
    expect(xpTotals([session("long", T, 200)], new Map(), [], []).held).toBe(200);
    expect(xpTotals([session("long", T, 200, true)], new Map(), [], []).held).toBe(0);
    expect(xpTotals([liveSession(running("r", T), T + 200 * 60_000)!], new Map(), [], []).held).toBe(0);
  });

  it("dates each gain: focus at its end, a paper when its marks were entered, a plan when its last focus ended", () => {
    const papers = new Map([["p", { deleted: false, parts: [{ label: "1" }] }]]);
    const old = { id: "a", paperId: "p", deleted: false, marks: { "1": 4 }, createdAt: T - 86_400_000, marksAt: T + 5 };
    const block = { id: "k", start: T, end: T + 60 * 60_000 };
    const ledger = xpLedger([session("s", T, 55)], papers, [old], [block]);
    expect(ledger).toEqual([
      { at: T + 5, source: "paper", ref: "a", xp: 50 },
      { at: T + 55 * 60_000, source: "plan", ref: "k", xp: 10 },
      { at: T + 55 * 60_000, source: "focus", ref: "s", xp: 55 },
    ]);
  });

  it("an old paper logged today earns today (D-019, D-023)", () => {
    const papers = new Map([["p", { deleted: false, parts: [{ label: "1" }] }]]);
    const old = { id: "a", paperId: "p", deleted: false, marks: { "1": 4 }, createdAt: T, marksAt: T };
    expect(xpBetween(xpLedger([], papers, [old], []), T).gained).toBe(50);
  });

  it("says how much was gained since a time and whether a level was reached", () => {
    const ledger = [
      { at: 1, source: "focus" as const, ref: "a", xp: 100 },
      { at: 10, source: "focus" as const, ref: "b", xp: 30 },
      { at: 20, source: "paper" as const, ref: "c", xp: 50 },
    ];
    expect(xpBetween(ledger, 5)).toEqual({ gained: 80, levelBefore: 1, levelAfter: 2 });
    expect(xpBetween(ledger, 5, 15)).toEqual({ gained: 30, levelBefore: 1, levelAfter: 2 });
    expect(xpBetween(ledger, 30)).toEqual({ gained: 0, levelBefore: 2, levelAfter: 2 });
  });
});
