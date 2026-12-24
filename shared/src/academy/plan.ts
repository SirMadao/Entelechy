/**
 * The revision plan (D-095): what to revise each week until the exams.
 *
 * The plan is Dan's own data: it loads from a file and lives in records, one
 * per week. Nothing is ticked twice: an item that names topics is done when
 * Academy's ordinary revision ticks (D-018) cover them, and a paper is done
 * when a sitting is logged. Only the rest, such as coursework, has its own tick.
 */
import { addDays, mondayOf } from "../chronos";
import type { EntRecord } from "../records";
import type { AttemptView, PaperView } from "./papers";
import type { Tick } from "./revision";
import { subject as subjectById } from "./subjects";

export const PLAN_FILE = "entelechy-revision-plan";
export const MAX_PLAN_WEEKS = 60;
export const MAX_PLAN_ITEMS = 40;
export const MAX_PLAN_TITLE = 160;
export const MAX_PLAN_WHEN = 24;
export const MAX_PLAN_NOTE = 400;
export const MAX_PLAN_TOPICS = 12;
/** On track while at least this share of the topics due so far is ticked (provisional, Claude's choice). */
export const ON_TRACK = 0.8;

export interface PlanItem {
  /** Unique in the plan, and kept when the plan is changed, so its tick is kept too. */
  id: string;
  subject: string | null;
  title: string;
  /** When in the week, such as "Tue" or "Sun 09:00". */
  when?: string;
  /** Topic codes, if the item is done by revising topics. */
  topics?: string[];
  /** The exam component, if the item is a past paper. */
  paper?: string;
}
export interface PlanWeekBody {
  /** The Monday it starts. */
  start: string;
  title: string;
  note?: string;
  items: PlanItem[];
}
/** Latest per item wins; done: false takes it back. */
export interface PlanDoneBody { item: string; done: boolean }

export interface RevisionPlan { weeks: PlanWeekBody[]; done: ReadonlySet<string> }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max && v === v.trim();
const onlyKeys = (o: Record<string, unknown>, keys: string[]) => Object.keys(o).every((k) => keys.includes(k));
const isMonday = (v: unknown): v is string =>
  typeof v === "string" && /^20[2-9]\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) && mondayOf(v) === v;
export const isPlanItemId = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9-]{1,40}$/.test(v);

function itemProblem(i: unknown): string | null {
  if (!isObject(i) || !onlyKeys(i, ["id", "subject", "title", "when", "topics", "paper"])) return "bad item";
  if (!isPlanItemId(i.id)) return "bad item ID";
  if (!isText(i.title, MAX_PLAN_TITLE)) return "bad item title";
  if (i.when !== undefined && !isText(i.when, MAX_PLAN_WHEN)) return "bad item time";
  const spec = typeof i.subject === "string" ? subjectById(i.subject) : undefined;
  if (i.subject !== null && !spec) return "unknown subject";
  if (i.paper !== undefined && (typeof i.paper !== "string" || !spec || !Object.hasOwn(spec.components, i.paper))) return "unknown paper";
  if (i.topics !== undefined) {
    if (i.paper !== undefined || !Array.isArray(i.topics) || i.topics.length < 1 || i.topics.length > MAX_PLAN_TOPICS || new Set(i.topics).size !== i.topics.length) return "bad topics";
    const unknown = (i.topics as unknown[]).find((t) => !spec?.topics.some(([code]) => code === t));
    if (unknown !== undefined) return `unknown topic ${String(unknown)}`;
  }
  return null;
}

/** What is wrong with a week, or null. */
export function planWeekProblem(b: Record<string, unknown>): string | null {
  if (!onlyKeys(b, ["start", "title", "note", "items"])) return "unexpected field";
  if (!isMonday(b.start)) return "start must be a Monday";
  if (!isText(b.title, MAX_PLAN_TITLE)) return "bad title";
  if (b.note !== undefined && !isText(b.note, MAX_PLAN_NOTE)) return "bad note";
  if (!Array.isArray(b.items) || b.items.length > MAX_PLAN_ITEMS) return "bad items";
  for (const i of b.items as unknown[]) { const p = itemProblem(i); if (p) return p; }
  const ids = (b.items as PlanItem[]).map((i) => i.id);
  return new Set(ids).size === ids.length ? null : "two items share an ID";
}

/** Reads a plan file. Throws, in plain words, on the first thing wrong: a file loads whole or not at all. */
export function parsePlanFile(text: string, fileName = "That"): PlanWeekBody[] {
  const notPlan = `${fileName} is not a revision plan file. Choose the .json file made for your plan.`;
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error(notPlan); }
  if (!isObject(raw) || raw.format !== PLAN_FILE || raw.version !== 1 || !Array.isArray(raw.weeks)) throw new Error(notPlan);
  if (raw.weeks.length < 1 || raw.weeks.length > MAX_PLAN_WEEKS) throw new Error(`A plan has 1 to ${MAX_PLAN_WEEKS} weeks.`);
  const ids = new Set<string>();
  const starts = new Set<string>();
  const weeks = raw.weeks.map((w: unknown, n) => {
    const where = isObject(w) && typeof w.start === "string" ? `the week of ${w.start}` : `week ${n + 1}`;
    const problem = isObject(w) ? planWeekProblem(w) : "bad week";
    if (problem) throw new Error(`The plan has a mistake in ${where}: ${problem}.`);
    const week = w as unknown as PlanWeekBody;
    if (starts.has(week.start)) throw new Error(`The plan has ${where} twice.`);
    starts.add(week.start);
    for (const { id } of week.items) {
      if (ids.has(id)) throw new Error(`The plan has a mistake in ${where}: two items share the ID ${id}.`);
      ids.add(id);
    }
    return week;
  });
  return weeks.sort((a, b) => (a.start < b.start ? -1 : 1));
}

const newer = (a: EntRecord, b: EntRecord | undefined) => !b || a.createdAt > b.createdAt || (a.createdAt === b.createdAt && a.id > b.id);

/** The plan: the latest save of each week, earliest first. A week saved empty has been taken out. */
export function foldPlan(records: readonly EntRecord[]): RevisionPlan {
  const weeks = new Map<string, EntRecord<"plan.week">>();
  const done = new Map<string, EntRecord<"plan.done">>();
  for (const r of records) {
    if (r.kind === "plan.week") {
      const w = r as EntRecord<"plan.week">;
      if (newer(w, weeks.get(w.body.start))) weeks.set(w.body.start, w);
    } else if (r.kind === "plan.done") {
      const d = r as EntRecord<"plan.done">;
      if (newer(d, done.get(d.body.item))) done.set(d.body.item, d);
    }
  }
  return {
    weeks: [...weeks.values()].map((r) => r.body).filter((w) => w.items.length).sort((a, b) => (a.start < b.start ? -1 : 1)),
    done: new Set([...done].filter(([, r]) => r.body.done).map(([id]) => id)),
  };
}

/* ---------- What is done ---------- */

export interface StudyLog { ticks: readonly Tick[]; papers: readonly PaperView[]; attempts: readonly AttemptView[] }

/** The first day from `since` on that a topic was ticked. A tick from before the week was not for the week. */
function tickedOn(ticks: readonly Tick[], subject: string | null, topic: string, since: string): string | null {
  let first: string | null = null;
  for (const t of ticks) if (t.subject === subject && t.topic === topic && t.on >= since && (first === null || t.on < first)) first = t.on;
  return first;
}

export interface ItemState {
  done: boolean;
  /** Topics still to tick. */
  left: string[];
  /** Topics whose only tick for this item is today's, so it can be taken back. */
  today: string[];
  /** A sitting of the paper is logged, so there is nothing to tick. */
  logged: boolean;
}

export function itemState(item: PlanItem, week: PlanWeekBody, plan: RevisionPlan, log: StudyLog, today: string): ItemState {
  if (item.topics) {
    const on = item.topics.map((t) => [t, tickedOn(log.ticks, item.subject, t, week.start)] as const);
    const left = on.filter(([, d]) => d === null).map(([t]) => t);
    return { done: !left.length, left, today: on.filter(([, d]) => d === today).map(([t]) => t), logged: false };
  }
  const end = addDays(week.start, 6);
  const logged = !!item.paper && log.attempts.some((a) => !a.deleted && a.satOn !== null && a.satOn >= week.start && a.satOn <= end
    && log.papers.some((p) => p.id === a.paperId && !p.deleted && p.subject === item.subject && p.component === item.paper));
  return { done: logged || plan.done.has(item.id), left: [], today: [], logged };
}

/** The week to show for a day: its own, else the next one, else the last. */
export function weekFor(plan: RevisionPlan, day: string): number {
  const i = plan.weeks.findIndex((w) => addDays(w.start, 6) >= day);
  return i === -1 ? plan.weeks.length - 1 : i;
}

export interface CatchUp { subject: string; topic: string; /** The Monday of the week it was planned for. */ week: string; doneToday: boolean }
export interface Standing {
  /** Different topics planned for the weeks already over, and how many have been ticked since. */
  due: number;
  done: number;
  onTrack: boolean;
  /** Topics missed, earliest first. One ticked today stays in the list, so a slip can be undone. */
  catchUp: CatchUp[];
}

/** Whether Dan is keeping up, by topics. This week never counts against them before it is over. */
export function standing(plan: RevisionPlan, ticks: readonly Tick[], today: string): Standing {
  const monday = mondayOf(today);
  const seen = new Set<string>();
  const catchUp: CatchUp[] = [];
  let done = 0;
  for (const w of plan.weeks) {
    if (w.start >= monday) break;
    for (const i of w.items) for (const topic of i.topics ?? []) {
      const key = `${i.subject}/${topic}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const on = tickedOn(ticks, i.subject, topic, w.start);
      if (on) done++;
      if (!on || on === today) catchUp.push({ subject: i.subject!, topic, week: w.start, doneToday: on === today });
    }
  }
  return { due: seen.size, done, onTrack: !seen.size || done / seen.size >= ON_TRACK, catchUp };
}
