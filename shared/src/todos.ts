/**
 * Chronos's to-do lists: one for each day and one for each week (D-064).
 *
 * A to-do is kept as records like everything else (D-050). An unfinished daily
 * to-do rolls over to today by itself: nothing is written, it is simply shown
 * as carried. Weekly lists start afresh each Monday, and Dan chooses what to
 * carry over or drop.
 */
import { mondayOf } from "./chronos";
import { dayKey } from "./day";
import type { EntRecord } from "./records";
import type { XpGain } from "./xp";

export const TODO_LISTS = ["day", "week"] as const;
export type TodoList = (typeof TODO_LISTS)[number];
export const MAX_TODO_TITLE = 100;
/** Length of a block made from a to-do, until Dan changes it. */
export const TODO_BLOCK_MIN = 30;

export interface TodoBody {
  title: string;
  list: TodoList;
  /** The London day it is for; for a weekly to-do, that week's Monday. */
  on: string;
}
export interface Todo extends TodoBody {
  id: string;
  createdAt: number;
  /** When Dan ticked it off, or null while it is still to do. */
  doneAt: number | null;
}

const newer = (a: EntRecord, b: EntRecord | undefined) => !b || a.createdAt > b.createdAt || (a.createdAt === b.createdAt && a.id > b.id);

/** To-dos, oldest first: latest edit and latest tick win, separately, so ticking on one device survives a rename on another. */
export function foldTodos(records: readonly EntRecord[]): Todo[] {
  const created = new Map<string, number>();
  const bodies = new Map<string, EntRecord>();
  const ticks = new Map<string, EntRecord>();
  const deleted = new Set<string>();
  for (const r of records) {
    if (r.kind === "todo.delete") deleted.add(r.ref);
    if (r.kind === "todo.tick" && newer(r, ticks.get(r.ref))) ticks.set(r.ref, r);
    if (r.kind === "todo.create") created.set(r.ref, Math.min(created.get(r.ref) ?? Infinity, r.createdAt));
    if ((r.kind === "todo.create" || r.kind === "todo.edit") && newer(r, bodies.get(r.ref))) bodies.set(r.ref, r);
  }
  const out: Todo[] = [];
  for (const [id, createdAt] of created) {
    if (deleted.has(id)) continue;
    const tick = ticks.get(id) as EntRecord<"todo.tick"> | undefined;
    out.push({ id, createdAt, ...(bodies.get(id)!.body as TodoBody), doneAt: tick?.body.done ? tick.createdAt : null });
  }
  return out.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
}

export interface DayTodo extends Todo {
  /** Left over from an earlier day. */
  carried: boolean;
}

/**
 * The daily list as seen on `day`. Unfinished to-dos from earlier days show on
 * today; finished ones stay on the day they were ticked. Unfinished first.
 */
export function todosForDay(todos: readonly Todo[], day: string, today: string): DayTodo[] {
  const shown = todos.filter((t) => t.list === "day" && (t.doneAt !== null
    ? dayKey(t.doneAt) === day
    : (t.on < today ? today : t.on) === day));
  return shown
    .map((t) => ({ ...t, carried: t.doneAt === null && t.on < today }))
    .sort((a, b) => Number(a.doneAt !== null) - Number(b.doneAt !== null));
}

export interface WeekTodos {
  monday: string;
  /** This week's list, unfinished first. */
  items: Todo[];
  done: number;
  /** Unfinished from earlier weeks, waiting for Dan to carry or drop. Only on the current week. */
  left: Todo[];
}

/** The weekly list for the week holding `day`. */
export function todosForWeek(todos: readonly Todo[], day: string, today: string): WeekTodos {
  const monday = mondayOf(day);
  const weekly = todos.filter((t) => t.list === "week");
  const items = weekly.filter((t) => t.on === monday).sort((a, b) => Number(a.doneAt !== null) - Number(b.doneAt !== null));
  const left = monday === mondayOf(today) ? weekly.filter((t) => t.on < monday && t.doneAt === null) : [];
  return { monday, items, done: items.filter((t) => t.doneAt !== null).length, left };
}

/** Where a new to-do goes when Dan is looking at `day`: never in the past. */
export const todoDate = (list: TodoList, day: string, today: string): string => {
  const on = day < today ? today : day;
  return list === "week" ? mondayOf(on) : on;
};

export const TODO_XP = 5;
export const TODOS_PER_DAY_XP = 5;

/**
 * XP for ticked to-dos (D-064): 5 each, for the first five ticked on a London
 * day, so splitting work into tiny to-dos earns nothing extra. Unticking or
 * deleting one takes its XP back (D-029).
 */
export function todoGains(todos: readonly Todo[]): XpGain[] {
  const counted = new Map<string, number>();
  const out: XpGain[] = [];
  const done = todos.filter((t): t is Todo & { doneAt: number } => t.doneAt !== null)
    .sort((a, b) => a.doneAt - b.doneAt || (a.id < b.id ? -1 : 1));
  for (const t of done) {
    const day = dayKey(t.doneAt);
    const n = counted.get(day) ?? 0;
    if (n >= TODOS_PER_DAY_XP) continue;
    counted.set(day, n + 1);
    out.push({ at: t.doneAt, source: "todo", ref: t.id, xp: TODO_XP });
  }
  return out;
}
