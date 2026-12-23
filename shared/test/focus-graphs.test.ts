import { describe, expect, it } from "vitest";
import { ACTIVITIES, addDays, londonInstant, type BlockView } from "../src/chronos";
import { addMonths, between, byDay, focusPieces, graphColours, graphDay, monthly, NO_SUBJECT, shares, timeline, totalMs, weekHours, yearWeeks, type GraphInput } from "../src/focus-graphs";

const MIN = 60_000;
const H = 60 * MIN;
const [REVISION, , CHESS, , GYM] = ACTIVITIES.map((a) => a.id) as [string, string, string, string, string];
const at = (day: string, minutes: number) => londonInstant(day, minutes);
const session = (id: string, from: number, mins: number, more: { activityId?: string | null; subject?: string | null } = {}) => ({
  id, activityId: REVISION as string | null, subject: null as string | null, confirmed: false,
  events: [{ type: "start" as const, at: from }, { type: "finish" as const, at: from + mins * MIN }], ...more,
});
const block = (start: number, mins: number, subject: string): BlockView => ({ id: `b${start}`, activityId: REVISION, subject, start, end: start + mins * MIN, deleted: false, plannedAt: 0 });
const input = (more: Partial<GraphInput>): GraphInput => ({ now: at("2027-01-20", 0), sessions: [], activities: ACTIVITIES, blocks: [], ...more });

describe("focus graphs", () => {
  it("cuts a late session at 04:00, not midnight", () => {
    const p = focusPieces(input({ sessions: [session("a", at("2027-01-11", 23 * 60), 360)] }));
    expect(p.map((x) => [x.day, (x.to - x.from) / H])).toEqual([["2027-01-11", 5], ["2027-01-12", 1]]);
    expect(graphDay(at("2027-01-12", 239))).toBe("2027-01-11");
    expect(graphDay(at("2027-01-12", 240))).toBe("2027-01-12");
  });

  it("uses the picked subject first, then the block at that time, then says there is none", () => {
    const nine = at("2027-01-11", 540);
    const p = focusPieces(input({
      sessions: [session("picked", nine, 60, { subject: "OCR Computer Science" }), session("planned", nine + 3 * H, 60), session("none", nine + 6 * H, 30), session("chess", nine + 8 * H, 15, { activityId: CHESS }), session("general", nine + 9 * H, 10, { activityId: null })],
      blocks: [block(nine, 60, "AQA Maths"), block(nine + 3 * H, 60, "AQA Maths")],
    }));
    expect(shares(p, "subject")).toEqual([
      { name: "AQA Maths", ms: H }, { name: "OCR Computer Science", ms: H }, { name: NO_SUBJECT, ms: 40 * MIN }, { name: "Chess", ms: 15 * MIN },
    ]);
    expect(shares(p, "kind").map((s) => s.name)).toEqual(["Revision", "Practice"]);
  });

  it("counts two overlapping sessions once", () => {
    const p = focusPieces(input({ sessions: [session("a", at("2027-01-11", 600), 60), session("b", at("2027-01-11", 630), 60)] }));
    expect(totalMs(p)).toBe(1.5 * H);
  });

  it("lists a month's days up to today, latest first, with bars placed from 04:00", () => {
    const p = focusPieces(input({ sessions: [session("a", at("2027-01-11", 600), 144)] }));
    const rows = timeline(p, "2027-01", "2027-01-12");
    expect([rows.length, rows[0]!.day, rows[11]!.day]).toEqual([12, "2027-01-12", "2027-01-01"]);
    expect(rows[1]!.ms).toBe(144 * MIN);
    expect(rows[1]!.bars[0]).toMatchObject({ left: 0.25, width: 0.1 });
    expect(timeline(p, "2026-12", "2027-01-12")).toHaveLength(31);
  });

  it("adds up months, with empty ones at zero", () => {
    const p = focusPieces(input({ sessions: [session("a", at("2026-11-30", 600), 60), session("b", at("2027-01-11", 600), 30)] }));
    const m = monthly(p, "kind", "2027-01-12", 6);
    expect(m.months).toEqual(["2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01"]);
    expect(m.lines).toEqual([{ name: "Revision", ms: [0, 0, 0, H, 0, 0.5 * H] }]);
    expect(addMonths("2026-12", 1)).toBe("2027-01");
  });

  it("lays out every day of a year once", () => {
    for (const year of [2024, 2026, 2027]) {
      const days = yearWeeks(year).flat().filter(Boolean);
      expect(days).toHaveLength(year === 2024 ? 366 : 365);
      expect(new Set(days).size).toBe(days.length);
    }
  });

  it("splits a week into focus, other timed, untracked and still to come", () => {
    const monday = "2027-01-11";
    const p = focusPieces(input({ sessions: [session("a", at(monday, 600), 120), session("gym", at(monday, 900), 60, { activityId: GYM })] }));
    const w = weekHours(p, monday, "subject", at("2027-01-12", 240));
    expect(w.shares).toEqual([{ name: NO_SUBJECT, ms: 2 * H }, { name: "Other timed", ms: H }]);
    expect([w.tracked / H, w.untracked / H, w.left / H, w.total / H]).toEqual([3, 21, 144, 168]);
    expect(weekHours(p, monday, "kind", at("2027-02-01", 0)).left).toBe(0);
    // The clocks go forward on Sunday 28 March 2027, so that week is an hour short.
    expect(weekHours([], "2027-03-22", "kind", 0).total / H).toBe(167);
  });

  it("gives every name its own colour", () => {
    const start = at("2027-01-11", 600);
    const own = { id: "x", name: "Economics", colour: "#51deff", kind: "revision" as const, defaultMin: 30 };
    const p = focusPieces(input({ activities: [...ACTIVITIES, own], sessions: ACTIVITIES.map((a, i) => session(a.id, start + i * H, 30, { activityId: a.id })).concat(session("x", start - H, 30, { activityId: "x" })) }));
    const colours = graphColours(p, [...ACTIVITIES, own]);
    const names = ["AQA Maths", "Edexcel Further Maths", "OCR Computer Science", "Other timed", ...new Set(p.filter((x) => x.focus).map((x) => x.subject))];
    expect(names).toContain("Economics");
    expect(new Set(names.map((n) => colours.get(n))).size).toBe(names.length);
  });

  it("keeps a year of sessions quick to work out", () => {
    const sessions = Array.from({ length: 2000 }, (_, i) => session(String(i).padStart(5, "0"), at("2026-01-05", 0) + i * 4 * H, 50));
    const blocks = Array.from({ length: 2000 }, (_, i) => block(at("2026-01-05", 0) + i * 4 * H, 60, "AQA Maths"));
    const began = performance.now();
    const p = focusPieces(input({ sessions, blocks }));
    expect(performance.now() - began).toBeLessThan(3000);
    expect(between(p, "2026-01-06", addDays("2026-01-06", 6)).length).toBeGreaterThan(40);
    expect(byDay(p).size).toBeGreaterThan(300);
  });
});
