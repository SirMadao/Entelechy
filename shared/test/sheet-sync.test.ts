import { describe, expect, it } from "vitest";
import { parseEdit, planSync, readTab, type SheetState, type SyncRow, type SyncTick } from "../src/academy/sheet-sync";

const HEAD = [["AQA A Level Maths (7357)"], [], ["Ref", "Topic", "Last Reviewed", "Days Since", "Difficulty", "# of Reviews"]];

describe("reading a tab", () => {
  it("reads serial dates, keeps line numbers and skips headings", () => {
    const rows = readTab("Maths", [...HEAD, ["Pure: Proof"], ["A", "Proof by contradiction", 46125, "=TODAY()-C5", 2, 1], ["B", "Partial fractions", "", "", "", ""]])!;
    expect(rows).toMatchObject([
      { line: 5, date: "2026-04-13", count: 1, dateCol: "C", countCol: "F" },
      { line: 6, date: null, count: 0 },
    ]);
    expect(rows[0]!.codes.length).toBeGreaterThan(0);
  });
  it("leaves formulas, notes and odd numbers alone, and other tabs out", () => {
    const rows = readTab("Maths", [...HEAD, ["A", "Proof by contradiction", "=C9", "", "", "=1+1"], ["B", "Partial fractions", "soon"], ["B", "Circles", 3]])!;
    expect(rows.map((r) => r.date)).toEqual(["other", "other", "other"]);
    expect(rows[0]!.count).toBeNull();
    expect(readTab("Tracker", [["Pure Math Topics", "Last Reviewed"], ["Circles", 46125]])).toBeNull();
  });
  it("keeps a row's key when rows are sorted, and tells repeats apart", () => {
    const a = ["A", "Proof by contradiction"], b = ["B", "Partial fractions"];
    const keys = (rows: string[][]) => readTab("Maths", [...HEAD, ...rows])!.map((r) => r.key);
    expect(keys([a, b]).reverse()).toEqual(keys([b, a]));
    expect(new Set(keys([a, a])).size).toBe(2);
  });
});

/** Rows and ticks that apply each plan, as the Worker does. */
function world(start: Partial<SyncRow>[], linkedAt = 1000) {
  const rows = start.map((r, i) => ({ key: `r${i}`, tab: "T", line: i + 1, title: `r${i}`, subject: "s", codes: ["X"], date: null, count: 0, dateCol: "C", countCol: "F", ...r })) as SyncRow[];
  let ticks: SyncTick[] = [];
  let state: SheetState = {};
  let n = 0;
  const tick = (topic: string, on: string, more: Partial<SyncTick> = {}) => {
    const t = { id: `app${++n}`, subject: "s", topic, on, fromSheet: false, createdAt: 2000, createdDay: on, ...more };
    ticks.push(t);
    return t.id;
  };
  const pass = (today = "2027-01-10", fail: "" | "write" | "after" = "") => {
    const p = planSync(rows, ticks, state, { today, linkedAt, newId: () => `sheet${++n}` });
    ticks = ticks.filter((t) => !p.remove.includes(t.id));
    for (const a of p.add) ticks.push({ ...a, fromSheet: true, createdAt: 2000, createdDay: today });
    state = p.before;
    if (fail === "write") return p;
    for (const w of p.writes) {
      const r = rows.find((x) => x.key === w.key)!;
      r.date = w.date;
      if (w.count !== null) r.count = w.count;
    }
    if (fail !== "after") state = p.after;
    return p;
  };
  const undo = (id: string) => { ticks = ticks.filter((t) => t.id !== id); };
  const quiet = () => { const p = pass(); expect([p.add, p.remove, p.writes]).toEqual([[], [], []]); };
  return { rows, tick, undo, pass, quiet, ticks: () => ticks.map((t) => `${t.topic} ${t.on}`).sort() };
}

describe("edits from the Sheet view", () => {
  const edit = (change: object, seen: object = change) => parseEdit({ key: "k", change, seen }, "2027-01-10");
  it("accepts what each column can hold and nothing else", () => {
    for (const ok of [{ date: "2027-01-10" }, { date: null }, { count: 0 }, { difficulty: 5 }, { difficulty: null }, { notes: "1/2 done" }, { date: "2027-01-09", count: 2 }]) expect(edit(ok)).not.toBeNull();
    for (const bad of [{}, { date: "2027-01-11" }, { date: "2027-02-30" }, { date: "9/1/27" }, { count: -1 }, { count: 1.5 }, { count: "2" }, { difficulty: 6 }, { notes: "=A1" }, { notes: "x".repeat(1001) }, { title: "x" }, { toString: 1 }])
      expect(edit(bad), JSON.stringify(bad)).toBeNull();
    expect(edit({ count: 1 }, {})).toBeNull();
    expect(parseEdit(null, "2027-01-10")).toBeNull();
  });
  it("reads headings, difficulty and notes", () => {
    const rows = readTab("Maths", [[...HEAD[0]!], [], ["Ref", "Topic", "Last Reviewed", "Difficulty", "Notes"], ["Pure: Proof"], ["A", "Proof by contradiction", "", 3, "ask"], ["Pure: Algebra"], ["B", "Circles", "", "=1", "=2"]])!;
    expect(rows).toMatchObject([{ section: "Pure: Proof", difficulty: 3, notes: "ask", difficultyCol: "D", notesCol: "E" }, { section: "Pure: Algebra", difficulty: "other", notes: "other", countCol: null }]);
  });
  it("clearing a date in Entelechy takes back the ticks it made", () => {
    const row = { key: "r", tab: "T", line: 1, title: "", subject: "s", codes: ["X"], count: 0, dateCol: "C", countCol: "F" } as unknown as SyncRow;
    const o = { today: "2027-01-10", linkedAt: 0, newId: () => "t1" };
    const first = planSync([{ ...row, date: "2027-01-10" }], [], {}, o);
    const ticks = [{ ...first.add[0]!, fromSheet: true, createdAt: 1, createdDay: "2027-01-10" }];
    expect(planSync([{ ...row, date: null }], ticks, first.after, o).remove).toEqual([]);
    expect(planSync([{ ...row, date: null }], ticks, first.after, { ...o, cleared: ["r"] }).remove).toEqual(["t1"]);
  });
});

describe("Sheet to Entelechy", () => {
  it("ticks every topic on a row when its date changes, once", () => {
    const w = world([{ codes: ["X", "Y"], date: "2027-01-02" }]);
    w.pass();
    expect(w.ticks()).toEqual(["X 2027-01-02", "Y 2027-01-02"]);
    w.quiet();
    w.rows[0]!.date = "2027-01-09";
    w.pass();
    expect(w.ticks()).toHaveLength(4);
    w.quiet();
  });
  it("does not spread a date to another row through a shared topic", () => {
    const w = world([{ codes: ["X"], date: "2025-01-17" }, { codes: ["X"], date: "2026-04-22" }]);
    w.pass();
    w.rows[1]!.date = "2027-01-09";
    w.pass();
    expect(w.rows[0]!.date).toBe("2025-01-17");
    w.quiet();
  });
  it("never sends the old import back", () => {
    const w = world([{ date: "2025-01-17" }, { date: "2026-12-20" }], 5000);
    w.tick("X", "2026-04-22", { createdDay: "2026-12-16" });
    w.tick("X", "2026-12-16", { createdDay: "2026-12-16" });
    expect(w.pass().writes).toEqual([]);
  });
  it("ignores a future date until its day, and never removes ticks for a cleared cell", () => {
    const w = world([{ date: "2027-02-01" }]);
    expect(w.pass("2027-01-10").add).toEqual([]);
    expect(w.pass("2027-02-01").add).toHaveLength(1);
    w.rows[0]!.date = null;
    const p = w.pass("2027-02-01");
    expect([p.remove, p.writes]).toEqual([[], []]);
    expect(w.ticks()).toEqual(["X 2027-02-01"]);
  });
  it("takes back a wrong date when Dan corrects it to an earlier one, unless another row still has it", () => {
    const w = world([{ date: "2027-01-09" }, { codes: ["Y"], date: "2027-01-09" }, { codes: ["Y"], date: "2027-01-09" }]);
    w.pass();
    w.rows[0]!.date = "2027-01-07";
    w.rows[1]!.date = "2027-01-07";
    w.pass();
    expect(w.ticks()).toEqual(["X 2027-01-07", "Y 2027-01-09"]);
    w.quiet();
  });
});

describe("Entelechy to Sheet", () => {
  it("writes the date and one more review, without ticking the row's other topics", () => {
    const w = world([{ codes: ["X", "Y"], date: "2027-01-02", count: 3 }]);
    w.pass();
    w.tick("X", "2027-01-10");
    w.pass();
    expect(w.rows[0]).toMatchObject({ date: "2027-01-10", count: 4 });
    w.quiet();
    expect(w.ticks()).not.toContain("Y 2027-01-10");
    // A second topic of the same row on the same day is the same review.
    w.tick("Y", "2027-01-10");
    w.quiet();
  });
  it("undoing a tick puts the date and count back", () => {
    const w = world([{ date: "2027-01-02", count: 3 }, { count: 0 }]);
    w.pass();
    const id = w.tick("X", "2027-01-10");
    w.pass();
    w.undo(id);
    w.pass();
    expect(w.rows).toMatchObject([{ date: "2027-01-02", count: 3 }, { date: null, count: 0 }]);
    w.quiet();
  });
  it("undoing one of two ticks goes back one step at a time", () => {
    const w = world([{ date: "2027-01-02", count: 3 }]);
    w.pass();
    const a = w.tick("X", "2027-01-08");
    w.pass();
    const b = w.tick("X", "2027-01-10");
    w.pass();
    w.undo(b);
    w.pass();
    expect(w.rows[0]).toMatchObject({ date: "2027-01-08", count: 4 });
    w.undo(a);
    w.pass();
    expect(w.rows[0]).toMatchObject({ date: "2027-01-02", count: 3 });
  });
  it("an undo leaves the cell alone once Dan has changed it, and his own count too", () => {
    const w = world([{ count: 1 }, { codes: ["Y"], count: 1 }]);
    const x = w.tick("X", "2027-01-08"), y = w.tick("Y", "2027-01-08");
    w.pass();
    w.rows[0]!.date = "2027-01-09";
    w.rows[1]!.count = 7;
    w.undo(x);
    w.undo(y);
    w.pass();
    expect(w.rows).toMatchObject([{ date: "2027-01-09", count: 2 }, { date: null, count: 7 }]);
  });
  it("keeps a newer Sheet date, and respects a cell Dan clears afterwards", () => {
    const w = world([{ date: "2027-01-09" }, { codes: ["Y"] }]);
    w.tick("X", "2027-01-08");
    w.tick("Y", "2027-01-08");
    w.pass();
    expect(w.rows[0]!.date).toBe("2027-01-09");
    w.rows[1]!.date = null;
    w.quiet();
    expect(w.rows[1]!.date).toBeNull();
  });
  it("never touches a formula or a note", () => {
    const w = world([{ date: "other" }, { count: null }]);
    w.tick("X", "2027-01-08");
    const p = w.pass();
    expect(p.writes).toMatchObject([{ key: "r1", date: "2027-01-08", count: null }]);
  });
});

describe("a pass cut short", () => {
  for (const fail of ["write", "after"] as const)
    it(`is finished by the next one (${fail === "write" ? "the Sheet was not written" : "written, but not recorded"})`, () => {
      const w = world([{ codes: ["X", "Y"], date: "2027-01-02", count: 3 }]);
      w.pass();
      const id = w.tick("X", "2027-01-10");
      w.pass("2027-01-10", fail);
      w.pass();
      expect(w.rows[0]).toMatchObject({ date: "2027-01-10", count: 4 });
      expect(w.ticks()).not.toContain("Y 2027-01-10");
      w.undo(id);
      w.pass("2027-01-10", fail);
      w.pass();
      expect(w.rows[0]).toMatchObject({ date: "2027-01-02", count: 3 });
      expect(w.ticks()).toEqual(["X 2027-01-02", "Y 2027-01-02"]);
      w.quiet();
    });
});
