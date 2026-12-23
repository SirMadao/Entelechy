/**
 * What Nexus may send to its AI provider (R5 level 3, D-030, D-057).
 *
 * This is an allowlist built field by field. Only what is named here can
 * leave the device: Chronos activity names, Dan's blocks from Chronos (their
 * activity, subject and times), exam dates, "Revise next" topics (public
 * specification titles), exercise and test names, past-paper scores, recent
 * Sanctuary focus sessions (activity, day, minutes), test personal bests and
 * the last numbers for each exercise, focus minutes by subject, each skill's
 * plan step with the latest chess ratings (D-083), and the time. Skills
 * session notes, pieces, projects, talks and mistakes never go. Nothing from
 * recovery notes (body data), result or match notes, opponents (other people),
 * quotes, tactics boards, practice items or any future journal, health or
 * money record can get in, because nothing here reads them.
 *
 * Google Calendar events never come from the device: the Worker reads them
 * itself and adds only each event's title and time (renderCalendar, D-062).
 *
 * The Worker checks the same shape again (checkContext) and refuses anything
 * extra, so a bug on a device cannot widen what is sent.
 */
import { sessionTopic, subjectTwins, blocksOnDay, foldActivities, foldBlocks, minuteOfDay, showClock, blockTitle, addDays } from "../chronos";
import { dayKey } from "../day";
import { foldAthlete, exerciseNames, lastNumbers, type WorkoutSet } from "../athlete";
import { foldSport, formatValue, testSummary, withWorkouts } from "../sport";
import { attemptTotal, foldAttempts, foldPapers, paperName, rankingInputs } from "../academy/papers";
import { checkEvents, creditedSpans, sessionState, startedAt, type CountedSession, type TimerEvent } from "../timer";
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
  /** Dan's Chronos blocks today and tomorrow. Google events are added on the Worker (renderCalendar). */
  plan: { title: string; day: string; start: string; end: string }[];
  /** Newest past-paper attempts with marks: score only, never the paper's text. */
  marks?: { paper: string; day: string; condition: string; score: string; mistakes: string }[];
  /** Finished Sanctuary sessions from the last fortnight, newest first. Overlaps are counted once. */
  focus?: { activity: string; day: string; start: string; minutes: string }[];
  /** Personal best and latest for each test Dan has a result for. Notes are never read. */
  bests?: { test: string; best: string; latest: string; day: string }[];
  /** The last sets of each exercise, most recently used first. */
  lifts?: { exercise: string; sets: string; day: string }[];
  /** Focus minutes by subject, as Observatory counts them: today, this week, last week and the four weeks before this one. */
  study?: { subject: string; today: string; week: string; lastWeek: string; fourWeeks: string }[];
  /** Each skill's plan: the step it is on, its goal and test, and chess's latest ratings. */
  skills?: { skill: string; step: string; goal: string; test: string; rating: string }[];
}

/** Fields added after the first release: optional so a cached older app is still accepted. */
const LATER_KEYS = ["marks", "focus", "bests", "lifts", "study", "skills"] as const;

/** The only record kinds the context is built from. A test checks this list stays this narrow. */
export const CONTEXT_KINDS: readonly RecordKind[] = [
  "activity.create", "activity.edit", "activity.delete",
  "block.create", "block.edit", "block.delete",
  "workout.create", "workout.edit", "athlete.delete",
  "sporttest.set", "result.create", "result.edit", "sport.delete",
  "timer.event", "timer.trim", "timer.discard",
  "paper.create", "paper.edit", "paper.delete", "attempt.create", "attempt.marks", "attempt.delete",
  "revision.tick", "revision.delete", "exam.set",
];

export const LIMITS = { list: 60, text: 120, revise: 9, exams: 12, plan: 30, marks: 12, focus: 20, bests: 30, lifts: 15, study: 12, skills: 5 } as const;
/** How far back Sanctuary sessions are sent. */
export const FOCUS_DAYS = 14;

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

  const names = new Map(activities.all.map((a) => [a.id, a.name]));
  const clock = (at: number) => showClock(minuteOfDay(at));
  const results = withWorkouts(sport, athlete.workouts);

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
    marks: paperScores(papers, attempts),
    focus: focusSessions(records, addDays(today, -FOCUS_DAYS)).map((f) => ({
      activity: clip(f.activityId ? names.get(f.activityId) ?? "Focus" : "Focus"), day: dayKey(f.start), start: clock(f.start), minutes: String(f.minutes),
    })),
    bests: sport.tests
      .map((t) => testSummary(t, results))
      .filter((s) => s.best && s.latest)
      .map((s) => ({ test: clip(s.test.name), best: formatValue(s.best!.value, s.test.unit), latest: formatValue(s.latest!.value, s.test.unit), day: dayKey(s.latest!.at) }))
      .slice(0, LIMITS.bests),
    lifts: exerciseNames(athlete.workouts).slice(0, LIMITS.lifts).flatMap((name) => {
      const last = lastNumbers(athlete.workouts, name);
      return last ? [{ exercise: clip(name), sets: clip(last.sets.map(showSet).join(", ")), day: dayKey(last.at) }] : [];
    }),
  };
}

/** "12", "8 @ 20kg", "1 for 45s". */
const showSet = (s: WorkoutSet) => `${s.reps}${s.kg ? ` @ ${s.kg}kg` : ""}${s.seconds ? ` for ${s.seconds}s` : ""}`;

const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

function paperScores(papers: ReturnType<typeof foldPapers>, attempts: ReturnType<typeof foldAttempts>): NonNullable<NexusContext["marks"]> {
  const byId = new Map(papers.filter((p) => !p.deleted).map((p) => [p.id, p]));
  return attempts
    .filter((a) => !a.deleted && a.marksAt !== null && byId.has(a.paperId))
    .sort((a, b) => b.marksAt! - a.marksAt! || (a.id < b.id ? 1 : -1))
    .flatMap((a) => {
      const paper = byId.get(a.paperId)!;
      const t = attemptTotal(paper, a);
      if (t.entered - t.skipped === 0) return [];
      const counts = new Map<string, number>();
      for (const m of Object.values(a.mistakes)) counts.set(m, (counts.get(m) ?? 0) + 1);
      return [{
        paper: clip(paperName(paper)),
        day: a.satOn ?? dayKey(a.createdAt),
        condition: a.condition,
        score: `${t.scored}/${t.available} (${pct(t.scored, t.available)}%)${t.complete ? "" : `, ${t.entered} of ${paper.parts.length} parts marked`}${t.skipped ? `, ${t.skipped} skipped` : ""}`,
        mistakes: [...counts].map(([k, n]) => `${n} ${k}`).join(", "),
      }];
    })
    .slice(0, LIMITS.marks);
}

/** Finished, kept Sanctuary sessions that started on or after `from`, newest first, with overlapping time counted once (timer.ts). */
function focusSessions(records: readonly EntRecord[], from: string): { activityId: string | null; start: number; minutes: number }[] {
  const twins = subjectTwins(records);
  const byRef = new Map<string, EntRecord[]>();
  for (const r of records) if (r.kind.startsWith("timer.")) byRef.set(r.ref, [...(byRef.get(r.ref) ?? []), r]);
  const sessions: (CountedSession & { activityId: string | null })[] = [];
  for (const [id, recs] of byRef) {
    if (recs.some((r) => r.kind === "timer.discard")) continue;
    const evRecs = recs.filter((r): r is EntRecord<"timer.event"> => r.kind === "timer.event")
      .sort((a, b) => a.body.at - b.body.at || (a.id < b.id ? -1 : 1));
    const events: TimerEvent[] = evRecs.map((r) => ({ type: r.body.type, at: r.body.at }));
    if (!events.length || !checkEvents(events).ok || sessionState(events) !== "finished") continue;
    const trims = recs.filter((r): r is EntRecord<"timer.trim"> => r.kind === "timer.trim")
      .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    const subjects = recs.filter((r): r is EntRecord<"timer.subject"> => r.kind === "timer.subject")
      .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    const { activityId } = sessionTopic(evRecs[0]!.body.activityId ?? null, subjects.at(-1)?.body.subject, twins);
    sessions.push({ id, events, trimEnd: trims.at(-1)?.body.end ?? null, activityId });
  }
  const credited = creditedSpans(sessions);
  return sessions
    .map((s) => ({ activityId: s.activityId, start: startedAt(s.events), minutes: Math.round((credited.get(s.id) ?? []).reduce((n, sp) => n + sp.to - sp.from, 0) / 60_000) }))
    .filter((s) => dayKey(s.start) >= from && s.minutes > 0)
    .sort((a, b) => b.start - a.start)
    .slice(0, LIMITS.focus);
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
  const later = LATER_KEYS.filter((k) => k in input);
  if (!exactly(input, [...keys, ...later])) return null;
  const s = (x: unknown): x is string => str(x);
  const ok =
    str(input.now, 40) && str(input.today, 10) &&
    list(input.activities, LIMITS.list, s) &&
    list(input.subjects, 10, shape(["id", "name"])) &&
    list(input.exercises, LIMITS.list, s) &&
    list(input.tests, LIMITS.list * 2, shape(["name", "section", "unit"])) &&
    list(input.reviseNext, LIMITS.revise, shape(["subject", "code", "title", "why"])) &&
    list(input.exams, LIMITS.exams, shape(["subject", "component", "day"])) &&
    list(input.plan, LIMITS.plan, shape(["title", "day", "start", "end"])) &&
    (!("marks" in input) || list(input.marks, LIMITS.marks, shape(["paper", "day", "condition", "score", "mistakes"]))) &&
    (!("focus" in input) || list(input.focus, LIMITS.focus, shape(["activity", "day", "start", "minutes"]))) &&
    (!("bests" in input) || list(input.bests, LIMITS.bests, shape(["test", "best", "latest", "day"]))) &&
    (!("lifts" in input) || list(input.lifts, LIMITS.lifts, shape(["exercise", "sets", "day"]))) &&
    (!("study" in input) || list(input.study, LIMITS.study, shape(["subject", "today", "week", "lastWeek", "fourWeeks"]))) &&
    (!("skills" in input) || list(input.skills, LIMITS.skills, shape(["skill", "step", "goal", "test", "rating"])));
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
  if (c.marks) lines.push(`Recent past-paper scores: ${c.marks.map((m) => `${m.paper} (${m.condition}, ${m.day}): ${m.score}${m.mistakes ? `; mistakes ${m.mistakes}` : ""}`).join("; ") || "none yet"}.`);
  if (c.focus) lines.push(`Sanctuary focus, last ${FOCUS_DAYS} days: ${c.focus.map((f) => `${f.day} ${f.start} ${f.activity} ${f.minutes}m`).join("; ") || "none"}.`);
  if (c.bests) lines.push(`Test bests (best / latest): ${c.bests.map((b) => `${b.test} ${b.best} / ${b.latest} on ${b.day}`).join("; ") || "none yet"}.`);
  if (c.lifts) lines.push(`Last sets per exercise: ${c.lifts.map((l) => `${l.exercise} ${l.sets} on ${l.day}`).join("; ") || "none yet"}.`);
  if (c.study) lines.push(`Focus minutes by subject (today / this week so far / last week / the four weeks before this one): ${c.study.map((s) => `${s.subject} ${s.today} / ${s.week} / ${s.lastWeek} / ${s.fourWeeks}`).join("; ") || "none"}.`);
  if (c.skills) lines.push(`Skills plans: ${c.skills.map((s) => `${s.skill}, step ${s.step}${s.goal ? `: ${s.goal}` : ""}${s.test ? ` (test: ${s.test})` : ""}${s.rating ? `, rating ${s.rating}` : ""}`).join("; ") || "none set up"}.`);
  return lines.join("\n");
}

/* ---------- what was just said ---------- */

/** Earlier turns of the same conversation, so "and tomorrow?" makes sense (D-083). */
export interface Turn { said: string; reply: string }
export const HISTORY_LIMITS = { turns: 3, text: 1000 } as const;
/** The turns if they are exactly that shape, none if there were none, or null. */
export function checkHistory(input: unknown): Turn[] | null {
  if (input === undefined) return [];
  const turn = shape(["said", "reply"], HISTORY_LIMITS.text);
  return list(input, HISTORY_LIMITS.turns, (x): x is Turn => turn(x) && !!x.said.trim() && !!x.reply.trim()) ? input : null;
}

/* ---------- Google Calendar, added on the Worker (D-062) ---------- */

/** Today and the next three days. */
export const CALENDAR_DAYS = 4;
export const CALENDAR_LIMITS = { events: 40, title: 80 } as const;

/** What the Worker reads from Google: title and time only, never guests, places or descriptions. */
export interface CalendarItem { title: string; start: number; end: number; allDay: boolean; blockId: string | null }

/**
 * Dan's Google Calendar events for the prompt. Events Chronos itself added
 * (blocks) are left out, because the plan line already has them. `null`
 * means Google is not connected; "failed" means it could not be read, so
 * Nexus says so instead of calling the day clear.
 */
export function renderCalendar(events: readonly CalendarItem[] | null | "failed", now: number): string {
  const today = dayKey(now);
  const last = addDays(today, CALENDAR_DAYS - 1);
  if (events === null) return "Google Calendar: not connected, so other events are unknown.";
  if (events === "failed") return "Google Calendar: could not be read just now, so other events are unknown; say so rather than calling a day clear.";
  const lines = events
    .filter((e) => !e.blockId)
    .slice(0, CALENDAR_LIMITS.events)
    .map((e) => {
      const title = clip(e.title.replace(/\s+/g, " ").trim() || "(no title)", CALENDAR_LIMITS.title);
      if (e.allDay) {
        const from = new Date(e.start).toISOString().slice(0, 10);
        const to = addDays(new Date(e.end).toISOString().slice(0, 10), -1);
        return `${from}${to > from ? ` to ${to}` : ""} all day ${title}`;
      }
      const endDay = dayKey(e.end);
      return `${dayKey(e.start)} ${showClock(minuteOfDay(e.start))}-${endDay !== dayKey(e.start) ? `${endDay} ` : ""}${showClock(minuteOfDay(e.end))} ${title}`;
    });
  return `Google Calendar events ${today} to ${last} (Dan's other commitments, e.g. work): ${lines.join("; ") || "none"}.`;
}
