/**
 * What Nexus may send to its AI provider (R5 level 3, D-030, D-057).
 *
 * This is an allowlist built field by field. Only what is named here can
 * leave the device: Chronos activity names, Dan's blocks from Chronos (their
 * activity, subject and times), exam dates, "Revise next" topics (public
 * specification titles), exercise and test names, and the time. Nothing from
 * recovery notes (body data), match notes or opponents (other people),
 * quotes, tactics boards, Google Calendar events or any future journal,
 * health or money record can get in, because nothing here reads them.
 *
 * The Worker checks the same shape again (checkContext) and refuses anything
 * extra, so a bug on a device cannot widen what is sent.
 */
import { blocksOnDay, foldActivities, foldBlocks, minuteOfDay, showClock, blockTitle, addDays } from "../chronos";
import { dayKey } from "../day";
import { foldAthlete, exerciseNames } from "../athlete";
import { foldSport } from "../sport";
import { foldAttempts, foldPapers, rankingInputs } from "../academy/papers";
import { rank } from "../academy/ranking";
import { foldExams, foldTicks, lastRevised, reviseNext } from "../academy/revision";
import { SUBJECTS } from "../academy/subjects";
import type { EntRecord, RecordKind } from "../records";

export interface NexusContext {
  /** "Thu 17 Dec 2026, 23:42" in London. */
  now: string;
  today: string;
  activities: string[];
  subjects: { id: string; name: string }[];
  exercises: string[];
  tests: { name: string; section: string; unit: string }[];
  reviseNext: { subject: string; code: string; title: string; why: string }[];
  exams: { subject: string; component: string; day: string }[];
  /** Dan's Chronos blocks today and tomorrow. Never Google events (D-030). */
  plan: { title: string; day: string; start: string; end: string }[];
}

/** The only record kinds the context is built from. A test checks this list stays this narrow. */
export const CONTEXT_KINDS: readonly RecordKind[] = [
  "activity.create", "activity.edit", "activity.delete",
  "block.create", "block.edit", "block.delete",
  "workout.create", "workout.edit", "athlete.delete",
  "sporttest.set", "sport.delete",
  "paper.create", "paper.edit", "paper.delete", "attempt.create", "attempt.marks", "attempt.delete",
  "revision.tick", "revision.delete", "exam.set",
];

export const LIMITS = { list: 60, text: 120, revise: 9, exams: 12, plan: 30 } as const;

const clip = (s: string, n: number = LIMITS.text) => (s.length > n ? s.slice(0, n) : s);

export function nexusContext(allRecords: readonly EntRecord[], now: number): NexusContext {
  const allowed = new Set(CONTEXT_KINDS);
  const records = allRecords.filter((r) => allowed.has(r.kind));
  const today = dayKey(now);
  const activities = foldActivities(records);
  const athlete = foldAthlete(records);
  const sport = foldSport(records);
  const papers = foldPapers(records);
  const attempts = foldAttempts(records);
  const ticks = foldTicks(records);

  const revise: NexusContext["reviseNext"] = [];
  for (const spec of SUBJECTS) {
    const inputs = rankingInputs(spec.id, papers, attempts);
    const ranking = rank(spec, inputs.papers, inputs.attempts, today);
    for (const item of reviseNext(spec, ranking, lastRevised(ticks, spec.id), today, undefined, 3)) {
      revise.push({ subject: spec.id, code: item.code, title: clip(item.title), why: clip(item.why) });
    }
  }

  const blocks = foldBlocks(records);
  const plan = [today, addDays(today, 1)].flatMap((day) =>
    blocksOnDay(blocks, day).map((b) => ({ title: clip(blockTitle(b, activities.all)), day, start: showClock(minuteOfDay(b.start)), end: showClock(minuteOfDay(b.end)) })),
  );

  return {
    now: new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now),
    today,
    activities: activities.active.map((a) => clip(a.name)).slice(0, LIMITS.list),
    subjects: SUBJECTS.map((s) => ({ id: s.id, name: s.name })),
    exercises: exerciseNames(athlete.workouts).map((n) => clip(n)).slice(0, LIMITS.list),
    tests: sport.tests.map((t) => ({ name: clip(t.name), section: t.section, unit: t.unit })).slice(0, LIMITS.list * 2),
    reviseNext: revise.slice(0, LIMITS.revise),
    exams: foldExams(records)
      .filter((e): e is typeof e & { day: string } => !!e.day && e.day >= today)
      .sort((a, b) => (a.day < b.day ? -1 : 1))
      .map((e) => ({ subject: e.subject, component: e.component, day: e.day }))
      .slice(0, LIMITS.exams),
    plan: plan.slice(0, LIMITS.plan),
  };
}

/* ---------- the Worker's check ---------- */

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, n: number = LIMITS.text): v is string => typeof v === "string" && v.length <= n;
const exactly = (o: Record<string, unknown>, keys: readonly string[]) => Object.keys(o).length === keys.length && keys.every((k) => k in o);

function list<T>(v: unknown, max: number, item: (x: unknown) => x is T): v is T[] {
  return Array.isArray(v) && v.length <= max && v.every(item);
}

const shape = <K extends string>(keys: readonly K[], n: number = LIMITS.text) => (x: unknown): x is Record<K, string> =>
  isObj(x) && exactly(x, keys) && keys.every((k) => str(x[k], n));

/**
 * Accepts a context only if it has exactly the allowed fields, each a short
 * string or a short list of them. Returns null for anything else.
 */
export function checkContext(input: unknown): NexusContext | null {
  if (!isObj(input)) return null;
  const keys = ["now", "today", "activities", "subjects", "exercises", "tests", "reviseNext", "exams", "plan"] as const;
  if (!exactly(input, keys)) return null;
  const s = (x: unknown): x is string => str(x);
  const ok =
    str(input.now, 40) && str(input.today, 10) &&
    list(input.activities, LIMITS.list, s) &&
    list(input.subjects, 10, shape(["id", "name"])) &&
    list(input.exercises, LIMITS.list, s) &&
    list(input.tests, LIMITS.list * 2, shape(["name", "section", "unit"])) &&
    list(input.reviseNext, LIMITS.revise, shape(["subject", "code", "title", "why"])) &&
    list(input.exams, LIMITS.exams, shape(["subject", "component", "day"])) &&
    list(input.plan, LIMITS.plan, shape(["title", "day", "start", "end"]));
  return ok ? (input as unknown as NexusContext) : null;
}

/** The context as short plain lines for the prompt. */
export function renderContext(c: NexusContext): string {
  const lines = [
    `Now: ${c.now} (Europe/London). Today is ${c.today}.`,
    `Chronos activities: ${c.activities.join(", ") || "none"}.`,
    `Subjects: ${c.subjects.map((s) => `${s.name} [${s.id}]`).join(", ")}.`,
    `Exercises Dan has logged before: ${c.exercises.join(", ") || "none yet"}.`,
    `Tests: ${c.tests.map((t) => `${t.name} (${t.section}, ${t.unit})`).join("; ") || "none"}.`,
    `Revise next: ${c.reviseNext.map((r) => `${r.title} [${r.subject} ${r.code}]: ${r.why}`).join("; ") || "nothing flagged"}.`,
    `Upcoming exams: ${c.exams.map((e) => `${e.subject} ${e.component} on ${e.day}`).join("; ") || "none"}.`,
    `Planned blocks: ${c.plan.map((p) => `${p.day} ${p.start}-${p.end} ${p.title}`).join("; ") || "none"}.`,
  ];
  return lines.join("\n");
}
