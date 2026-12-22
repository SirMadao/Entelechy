import { describe, expect, it } from "vitest";
import { ACTIVITIES, londonInstant, type BlockView } from "../src/chronos";
import { newId } from "../src/ids";
import { checkActivityNames, planSchedule, scheduleFromTool } from "../src/nexus";
import { validateRecord } from "../src/records";

// Thursday 14 January 2027, 10:00 London.
const NOW = londonInstant("2027-01-14", 10 * 60);
const entry = (o: Record<string, unknown>) => ({ title: "Maths", activity: "", subject: "", day: "friday", start: "09:00", end: "10:00", unsure: false, ...o });
const read = (...entries: Record<string, unknown>[]) => scheduleFromTool({ entries, note: "" }, ACTIVITIES, NOW);
const plan = (rows: ReturnType<typeof read>["rows"], blocks: BlockView[] = [], events: { title: string; start: number; end: number }[] = []) =>
  planSchedule(rows, ACTIVITIES, blocks, events, () => newId(NOW));

describe("reading a schedule photo (D-067)", () => {
  it("puts weekdays on their next date, and today's finished ones next week", () => {
    const r = read(entry({ day: "thursday", start: "08:00", end: "09:00" }), entry({ day: "thursday", start: "11:00", end: "12:00" }), entry({ day: "monday" }));
    expect(r.rows.map((x) => `${x.day} ${x.start}`)).toEqual(["2027-01-14 11:00", "2027-01-18 09:00", "2027-01-21 08:00"]);
  });

  it("keeps dated entries that are over, marked", () => {
    const r = read(entry({ day: "2027-01-13" }), entry({ day: "2027-01-15" }));
    expect(r.rows.map((x) => [x.day, x.check])).toEqual([["2027-01-13", "Already over"], ["2027-01-15", ""]]);
  });

  it("runs an entry with only a start time until the next one", () => {
    const r = read(entry({ title: "Wake up", start: "07:00", end: "" }), entry({ title: "Stretch ~m", activity: "Morning stretch", start: "07:05", end: "07:15" }), entry({ title: "Sleep", start: "23:30", end: "" }));
    expect(r.rows.map((x) => `${x.title} ${x.start}-${x.end}`)).toEqual(["Wake up 07:00-07:05", "Morning stretch 07:05-07:15", "Sleep 23:30-00:30"]);
    expect(r.rows[0]!.check).toBe("No end time shown, so it runs until the next entry");
  });

  it("marks what was guessed or missing instead of hiding it", () => {
    const r = read(entry({ end: "", unsure: true }), entry({ title: "Work", day: "" }), entry({ title: "Form", start: "?" }));
    expect(r.rows[0]).toMatchObject({ end: "10:00", check: "Hard to read. No end time shown, so I guessed" });
    expect(r.rows[1]).toMatchObject({ day: "", check: "No day shown" });
    expect(r.problems).toEqual(["Form has no start time I could read."]);
    expect(plan(r.rows).notes[r.rows[1]!.key]).toEqual({ problem: "Needs a day" });
  });

  it("survives anything the model could return", () => {
    for (const bad of [null, 3, [], {}, { entries: "x" }, { entries: [null, 4, {}, { title: 5 }] }, { entries: [entry({ day: "2027-02-31" })] }, { todos: [null, 3, {}, { title: 4 }] }]) {
      const r = scheduleFromTool(bad, ACTIVITIES, NOW);
      expect(r.rows.every((x) => x.day === "")).toBe(true);
    }
  });

  it("makes one new activity per new name, and uses Chronos's own where it has one", () => {
    const r = read(entry({}), entry({ title: "MATHS", day: "monday" }), entry({ title: "gym", day: "monday", start: "17:00", end: "18:00" }),
      entry({ title: "Revise", activity: "Revision", subject: "AQA Maths", day: "tuesday" }));
    const p = plan(r.rows);
    expect(p.activities).toHaveLength(1);
    expect(p.blocks).toHaveLength(4);
    expect(p.blocks.map((b) => b.body.activityId)).toEqual([p.activities[0]!.id, p.activities[0]!.id, ACTIVITIES[4]!.id, ACTIVITIES[0]!.id]);
    expect(p.blocks[3]!.body.subject).toBe("AQA Maths");
    const id = newId(NOW);
    for (const [kind, body] of [...p.activities.map((a) => ["activity.create", a.body]), ...p.blocks.map((b) => ["block.create", b.body])] as const) {
      expect(validateRecord({ id, kind, ref: id, deviceId: id, createdAt: NOW, body }).ok).toBe(true);
    }
  });

  it("runs a night shift into the next morning, and refuses times that make no sense", () => {
    const [night] = read(entry({ title: "Work", start: "22:00", end: "06:00" })).rows;
    expect(plan([night!]).blocks[0]!.body).toMatchObject({ start: londonInstant("2027-01-15", 22 * 60), end: londonInstant("2027-01-16", 6 * 60) });
    expect(plan([{ ...night!, end: "21:00" }]).notes[night!.key]).toEqual({ problem: "Check the times" });
  });

  it("skips what is already in Chronos and warns about clashes", () => {
    const rows = read(entry({ title: "Gym" }), entry({ title: "Work", start: "12:00", end: "15:00" })).rows;
    const kept: BlockView = { id: newId(NOW), activityId: ACTIVITIES[4]!.id, subject: null, start: londonInstant("2027-01-15", 540), end: londonInstant("2027-01-15", 600), deleted: false, plannedAt: NOW };
    const p = plan(rows, [kept], [{ title: "Dentist", start: londonInstant("2027-01-15", 14 * 60), end: londonInstant("2027-01-15", 16 * 60) }]);
    expect(p.blocks).toHaveLength(1);
    expect(p.notes[rows[0]!.key]).toEqual({ duplicate: true });
    expect(p.notes[rows[1]!.key]).toEqual({ newActivity: true, warning: "Overlaps Dentist" });
    expect(plan(rows, [{ ...kept, deleted: true }]).blocks).toHaveLength(2);
  });

  describe("a planner page's To Do list (D-074)", () => {
    const page = (day: string, ...marks: [string, string][]) => scheduleFromTool({
      entries: [entry({ title: "essay", day })], todos: marks.map(([title, mark]) => ({ title, day, mark })), note: "",
    }, ACTIVITIES, NOW);

    it("offers what is still to do, and never an old page's list", () => {
      const r = page("2027-01-15", ["Essay", "none"], ["Piano", "tick"], ["Read", "cross"]);
      expect(r.todos.map((t) => [t.title, t.check])).toEqual([["Essay", ""], ["Read", "Crossed on the page"]]);
      expect(r.problems).toEqual(["Left out 1 ticked to-do."]);
      const old = page("2027-01-13", ["Essay", "none"]);
      expect(old.todos).toEqual([]);
      expect(old.problems).toEqual(["Left out the to-do list, because that day is over."]);
    });

    it("links an entry to the to-do of the same name instead of making an activity", () => {
      const r = page("2027-01-15", ["Essay", "none"]);
      const p = planSchedule(r.rows, ACTIVITIES, [], [], () => newId(NOW), r.todos, []);
      expect(p.activities).toEqual([]);
      expect(p.todos).toMatchObject([{ body: { title: "Essay", list: "day", on: "2027-01-15" } }]);
      expect(p.blocks[0]!.body).toMatchObject({ title: "Essay", todoId: p.todos[0]!.id });
      const id = newId(NOW);
      for (const [kind, body] of [["todo.create", p.todos[0]!.body], ["block.create", p.blocks[0]!.body]] as const) {
        expect(validateRecord({ id, kind, ref: id, deviceId: id, createdAt: NOW, body }).ok).toBe(true);
      }
      // The same page again, once saved, adds nothing.
      const todos = [{ id: p.todos[0]!.id, ...p.todos[0]!.body, createdAt: NOW, doneAt: null }];
      const blocks = [{ id, ...p.blocks[0]!.body, deleted: false, plannedAt: NOW }];
      const again = planSchedule(r.rows, ACTIVITIES, blocks, [], () => newId(NOW), r.todos, todos);
      expect([again.blocks, again.todos, again.activities]).toEqual([[], [], []]);
    });
  });

  it("only passes on a short list of short activity names", () => {
    expect(checkActivityNames(["Gym", " Chess\n"])).toEqual(["Gym", "Chess"]);
    for (const bad of [undefined, "Gym", [4], ["x".repeat(41)], Array(61).fill("a")]) expect(checkActivityNames(bad)).toBeNull();
  });
});
