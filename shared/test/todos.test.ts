import { describe, expect, it } from "vitest";
import { blockTitle, foldBlocks, londonInstant, TODO_ACTIVITY } from "../src/chronos";
import { newId } from "../src/ids";
import { progression } from "../src/progression";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../src/records";
import { foldTodos, todoDate, todoGains, todosForDay, todosForWeek, type TodoBody } from "../src/todos";
import { xpTotals } from "../src/xp";

// Wednesday 14 April 2027, London (BST). Its week starts on Monday the 12th.
const at = (day: string, hour = 9) => londonInstant(day, hour * 60);
const WED = "2027-04-14";
const DEV = newId(at(WED));
const rec = <K extends RecordKind>(kind: K, ref: string, body: RecordBodies[K], createdAt = at(WED)): EntRecord<K> =>
  ({ id: newId(createdAt), kind, ref, deviceId: DEV, createdAt, body });
const add = (title: string, list: TodoBody["list"], on: string, createdAt = at(on)) => {
  const ref = newId(createdAt);
  return { ref, r: rec("todo.create", ref, { title, list, on }, createdAt) };
};

describe("to-do records", () => {
  const ref = newId(at(WED));
  it("accepts well-formed to-dos and refuses the rest", () => {
    const ok = (kind: RecordKind, body: unknown) => validateRecord(rec(kind, ref, body as never)).ok;
    expect(ok("todo.create", { title: "Print papers", list: "day", on: WED })).toBe(true);
    expect(ok("todo.edit", { title: "Print papers", list: "week", on: "2027-04-12" })).toBe(true);
    expect(ok("todo.tick", { done: false })).toBe(true);
    expect(ok("todo.delete", {})).toBe(true);
    expect(ok("todo.create", { title: " ", list: "day", on: WED })).toBe(false);
    expect(ok("todo.create", { title: "x".repeat(101), list: "day", on: WED })).toBe(false);
    expect(ok("todo.create", { title: "A", list: "month", on: WED })).toBe(false);
    expect(ok("todo.create", { title: "A", list: "week", on: WED })).toBe(false); // not a Monday
    expect(ok("todo.tick", { done: "yes" })).toBe(false);
  });
  it("lets a block carry its to-do, but only with both title and to-do", () => {
    const block = { activityId: TODO_ACTIVITY.id, subject: null, start: at(WED, 17), end: at(WED, 18) };
    const full = rec("block.create", ref, { ...block, title: "Print papers", todoId: newId(at(WED)) });
    expect(validateRecord(full).ok).toBe(true);
    expect(blockTitle(foldBlocks([full])[0]!)).toBe("Print papers");
    expect(validateRecord(rec("block.create", ref, { ...block, title: "Print papers" })).ok).toBe(false);
    expect(validateRecord(rec("block.create", ref, block)).ok).toBe(true);
  });
});

describe("folding to-dos", () => {
  it("keeps a tick from one device when another renames it, whatever order records arrive in", () => {
    const a = add("Print", "day", WED);
    const records = [
      rec("todo.edit", a.ref, { title: "Print papers", list: "day", on: WED }, at(WED, 11)),
      rec("todo.tick", a.ref, { done: true }, at(WED, 10)),
      a.r,
    ];
    expect(foldTodos(records)).toMatchObject([{ title: "Print papers", doneAt: at(WED, 10) }]);
    expect(foldTodos([...records, rec("todo.tick", a.ref, { done: false }, at(WED, 12))])[0]!.doneAt).toBeNull();
    expect(foldTodos([...records, rec("todo.delete", a.ref, {}, at(WED, 12))])).toEqual([]);
  });
});

describe("the daily list", () => {
  const old = add("From Monday", "day", "2027-04-12");
  const now = add("Today", "day", WED);
  const next = add("Tomorrow", "day", "2027-04-15", at(WED));
  const base = [old.r, now.r, next.r];

  it("carries unfinished to-dos to today, and leaves later ones on their day", () => {
    const todos = foldTodos(base);
    expect(todosForDay(todos, WED, WED).map((t) => [t.title, t.carried])).toEqual([["From Monday", true], ["Today", false]]);
    expect(todosForDay(todos, "2027-04-12", WED)).toEqual([]);
    expect(todosForDay(todos, "2027-04-15", WED).map((t) => t.title)).toEqual(["Tomorrow"]);
  });
  it("keeps a finished to-do on the London day it was ticked, below unfinished ones", () => {
    // 00:30 London on the 15th is still the 14th in UTC.
    const todos = foldTodos([...base, rec("todo.tick", old.ref, { done: true }, at(WED)), rec("todo.tick", now.ref, { done: true }, londonInstant("2027-04-15", 30))]);
    expect(todosForDay(todos, WED, "2027-04-15").map((t) => t.title)).toEqual(["From Monday"]);
    expect(todosForDay(todos, "2027-04-15", "2027-04-15").map((t) => t.title)).toEqual(["Tomorrow", "Today"]);
  });
  it("never adds a to-do to the past", () => {
    expect(todoDate("day", "2027-04-10", WED)).toBe(WED);
    expect(todoDate("day", "2027-04-16", WED)).toBe("2027-04-16");
    expect(todoDate("week", "2027-04-10", WED)).toBe("2027-04-12");
    expect(todoDate("week", "2027-04-20", WED)).toBe("2027-04-19");
  });
});

describe("the weekly list", () => {
  it("starts fresh on Monday and offers what was left, until it is carried", () => {
    const a = add("Finish essay", "week", "2027-04-05");
    const b = add("Done last week", "week", "2027-04-05");
    const c = add("Two papers", "week", "2027-04-12");
    const records: EntRecord[] = [a.r, b.r, c.r, rec("todo.tick", b.ref, { done: true }, at("2027-04-07")), rec("todo.tick", c.ref, { done: true })];
    const week = todosForWeek(foldTodos(records), WED, WED);
    expect(week.items.map((t) => t.title)).toEqual(["Two papers"]);
    expect(week.done).toBe(1);
    expect(week.left.map((t) => t.title)).toEqual(["Finish essay"]);
    expect(todosForWeek(foldTodos(records), "2027-04-20", WED).left).toEqual([]);

    const carried = todosForWeek(foldTodos([...records, rec("todo.edit", a.ref, { title: "Finish essay", list: "week", on: "2027-04-12" })]), WED, WED);
    expect(carried.items.map((t) => t.title)).toEqual(["Finish essay", "Two papers"]);
    expect(carried.left).toEqual([]);
  });
});

describe("to-do XP", () => {
  it("pays 5 for each of the first five ticked a day, and takes it back when unticked", () => {
    const many = Array.from({ length: 7 }, (_, i) => add(`T${i}`, i % 2 ? "week" : "day", i % 2 ? "2027-04-12" : WED));
    const ticks = many.map((t, i) => rec("todo.tick", t.ref, { done: true }, at(WED, 10) + i));
    const records: EntRecord[] = [...many.map((t) => t.r), ...ticks];
    const gains = todoGains(foldTodos(records));
    expect(gains.reduce((a, g) => a + g.xp, 0)).toBe(25);
    expect(xpTotals([], new Map(), [], [], gains)).toMatchObject({ todos: 25, total: 25 });
    const unticked = foldTodos([...records, ...many.slice(0, 5).map((t) => rec("todo.tick", t.ref, { done: false }, at(WED, 12)))]);
    expect(todoGains(unticked).reduce((a, g) => a + g.xp, 0)).toBe(10);
  });
  it("counts in the level", () => {
    const a = add("One", "day", WED);
    const todos = foldTodos([a.r, rec("todo.tick", a.ref, { done: true })]);
    const none = { sessions: [], papers: [], attempts: [], blocks: [], quests: [], exams: [], worn: null, now: at(WED, 20) };
    expect(progression({ ...none, todos }).total).toBe(5);
    expect(progression(none).total).toBe(0);
  });
});
