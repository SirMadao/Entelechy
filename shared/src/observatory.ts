/**
 * Observatory: patterns across the records the app already keeps, each with
 * the evidence behind it. Built to ChatGPT's design and spec (D-076). Nothing
 * is stored. It says what went together, never what caused what, and below a
 * minimum amount of evidence it says what is missing instead of guessing.
 */
import type { Night } from "./health";
import { attemptTotal, marksFor, type AttemptView, type PaperView } from "./academy/papers";
import { daysBetween, type ExamDate } from "./academy/revision";
import { sectionOf, subject as subjectById, SUBJECTS } from "./academy/subjects";
import { streak, type Workout } from "./athlete";
import { ACTIVITIES, activity, addDays, londonInstant, minuteOfDay, mondayOf, type Activity, type BlockView } from "./chronos";
import { dayKey } from "./day";
import type { Idea } from "./ideas";
import { sessionOf } from "./plans";
import type { AthleteEvent, ProgSession } from "./progression";
import type { SportResult } from "./sport";
import { creditedSpans, startedAt, type Span } from "./timer";
import { dowOf, type Slot } from "./week-template";
import { PLAN_GRACE_MS } from "./xp";

/** The least evidence each comparison needs (ChatGPT's spec). */
export const NEED = { scoreLine: 2, topicPapers: 3, focusDays: 5, bodyDays: 4 } as const;
/** A topic ranking uses this many of the latest papers, and the score line this many. */
const TOPIC_PAPERS = 3;
const LINE_PAPERS = 6;
/** A sitting with more than half its marks skipped says little about the paper. */
const MIN_ATTEMPTED = 0.5;
const BODY_WINDOW_DAYS = 28;
export const WINDOW_MIN = 120;
/** Totals this close count as the same. */
const CLOSE_MS = 10 * 60_000;

/** Results that are a run: the sprints, the distances from 60 m to 5 km, and the Yo-Yo test. */
const tid = (n: number) => `00000000-0000-7000-8000-${n.toString(16).padStart(12, "0")}`;
export const RUN_TESTS: ReadonlySet<string> = new Set([0x107, 0x108, 0x109, 0x201, 0x202, 0x203, 0x204, 0x205, 0x206, 0x207].map(tid));
/** Planned sessions that are runs, though they are logged as workouts. */
const RUN_SESSIONS = new Set(["aerobic", "engine"]);

/** A session with the subject Dan picked in Sanctuary, if he did (D-081). */
export type TimedSession = ProgSession & { subject?: string | null };

export interface ObservatoryInput {
  /** Any day of the week to look at. */
  day: string;
  now: number;
  /** Finished sessions, plus a running one as `liveSession` makes it. Discarded sessions left out. */
  sessions: readonly TimedSession[];
  activities: readonly Activity[];
  blocks: readonly BlockView[];
  papers: readonly PaperView[];
  attempts: readonly AttemptView[];
  exams: readonly ExamDate[];
  workouts: readonly Workout[];
  athlete: readonly AthleteEvent[];
  results: readonly SportResult[];
  /** The weekly routine, Monday first, so suggestions use Dan's own study slots. */
  template: readonly (readonly Slot[])[];
  /** Which paper the Study screen shows, as `paperKey`, or null to choose. */
  paper?: string | null;
  /** Nights from the iPhone, for the 168-hour week (D-084). */
  nights?: readonly Night[];
}

export interface Score { paperId: string; series: string; on: string; scored: number; available: number; skipped: number; pct: number }
export interface TopicLoss { id: string; name: string; lost: number }
export interface MissedPart { paperId: string; series: string; label: string; lost: number }
export interface PaperStudy {
  key: string;
  subjectId: string;
  component: string;
  subject: string;
  /** "Paper 1", "Core Pure 1". */
  name: string;
  /** Latest timed sitting of each paper, oldest first. */
  scores: Score[];
  /** Over the latest three papers, or null below that many. */
  topics: { rows: TopicLoss[]; lost: number; available: number; missed: MissedPart[] } | null;
}
export interface ExamRow { subject: string; name: string; day: string; days: number }

export interface FocusDay { day: string; name: string; ms: number; studyMs: number; plannedMs: number; future: boolean; trained: boolean }
export interface FocusWindow { start: number; ms: number; days: number }
export interface BodyRow { kind: "workout" | "stretch" | "run" | "football"; days: boolean[]; count: number }

export interface Observatory {
  monday: string;
  sunday: string;
  /** The week holding today. */
  current: boolean;
  /** The last day counted: today, or the week's Sunday. */
  asOf: string;
  study: {
    options: { key: string; label: string; papers: number }[];
    paper: PaperStudy;
    revision: { ms: number; sessions: number; rows: { subject: string | null; ms: number }[] };
    exams: ExamRow[];
  };
  focus: {
    days: FocusDay[];
    ms: number;
    plannedMs: number;
    sessions: number;
    loggedDays: number;
    /** Every two-hour window from the first to the last used (06:00 to 22:00 at least), with ms for each day. */
    heat: { start: number; days: number[] }[];
    heatMs: number;
    /** Null below five logged days. */
    busiest: FocusWindow | null;
    /** The planned day furthest below its plan, or null. */
    shortest: FocusDay | null;
    /** Days that reached their planned time. */
    reached: FocusDay[];
  };
  body: {
    rows: BodyRow[];
    trainingDays: number;
    /** Days in a row with any stretch, and weeks in a row with training. */
    stretchStreak: number;
    trainingWeeks: number;
    /** Study on days with and without training, over the last 28 whole days with a study log. */
    compare: { from: string; to: string; trained: { days: number; meanMs: number }; rest: { days: number; meanMs: number }; ready: boolean };
  };
}

const NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;
const LONG = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const longDay = (day: string) => LONG[dowOf(day)]!;

const sumMs = (spans: readonly Span[]) => spans.reduce((s, x) => s + x.to - x.from, 0);
export const paperKey = (subjectId: string, component: string) => `${subjectId}/${component}`;

/* ---------- words ---------- */

/** "16h", "1h 45m" or "30m". */
export function hours(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60_000));
  const h = Math.floor(m / 60);
  return h === 0 ? `${m}m` : m % 60 ? `${h}h ${String(m % 60).padStart(2, "0")}m` : `${h}h`;
}
/** "3 hours", "1 hour 30 minutes" or "30 minutes", for sentences. */
export function hoursInWords(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60_000));
  const h = Math.floor(m / 60);
  const part = (n: number, one: string) => (n ? `${n} ${one}${n === 1 ? "" : "s"}` : "");
  return [part(h, "hour"), part(m % 60, "minute")].filter(Boolean).join(" ") || "0 minutes";
}
/** "8 to 10 am", "10 am to 12 pm" or "10 pm to midnight". */
export function windowName(start: number): string {
  const h = Math.floor(start / 60);
  const end = h + WINDOW_MIN / 60;
  const half = (x: number) => (x % 24 < 12 ? "am" : "pm");
  const n = (x: number) => x % 12 || 12;
  if (h === 0) return `midnight to ${n(end)} am`;
  if (end === 24) return `${n(h)} pm to midnight`;
  return half(h) === half(end) ? `${n(h)} to ${n(end)} ${half(end)}` : `${n(h)} ${half(h)} to ${n(end)} ${half(end)}`;
}
/** Whole marks, or one decimal when a part was shared between topics. */
export const marksText = (n: number) => String(Math.round(n * 10) / 10);

/* ---------- study ---------- */

function paperStudy(subjectId: string, component: string, input: ObservatoryInput, asOf: string): PaperStudy {
  const spec = subjectById(subjectId)!;
  const papers = new Map(input.papers.filter((p) => !p.deleted && p.subject === subjectId && p.component === component).map((p) => [p.id, p]));
  const latest = new Map<string, { on: string; attempt: AttemptView; paper: PaperView }>();
  for (const attempt of input.attempts) {
    const paper = papers.get(attempt.paperId);
    if (!paper || attempt.deleted || attempt.condition !== "timed" || !attempt.satOn || attempt.satOn > asOf) continue;
    const t = attemptTotal(paper, attempt);
    if (!t.complete || t.available < MIN_ATTEMPTED * t.paperMarks) continue;
    const prev = latest.get(paper.id);
    if (!prev || attempt.satOn > prev.on || (attempt.satOn === prev.on && attempt.createdAt > prev.attempt.createdAt)) latest.set(paper.id, { on: attempt.satOn, attempt, paper });
  }
  const sat = [...latest.values()].sort((a, b) => (a.on < b.on ? -1 : a.on > b.on ? 1 : a.attempt.createdAt - b.attempt.createdAt));
  const scores = sat.map(({ on, attempt, paper }): Score => {
    const t = attemptTotal(paper, attempt);
    return { paperId: paper.id, series: paper.series, on, scored: t.scored, available: t.available, skipped: t.skipped, pct: Math.round((100 * t.scored) / t.available) };
  });

  let topics: PaperStudy["topics"] = null;
  if (sat.length >= NEED.topicPapers) {
    const lost = new Map<string, number>();
    const parts: (MissedPart & { sections: string[] })[] = [];
    let available = 0;
    for (const { paper, attempt } of sat.slice(-TOPIC_PAPERS)) {
      const marks = marksFor(paper, attempt);
      for (const part of paper.parts) {
        const got = marks[part.label];
        if (typeof got !== "number") continue;
        available += part.marks;
        const gone = part.marks - got;
        if (gone <= 0) continue;
        // A part on two topics splits its lost marks evenly between them.
        const sections = part.topics.map((c) => sectionOf(spec, c));
        for (const s of sections) lost.set(s, (lost.get(s) ?? 0) + gone / sections.length);
        parts.push({ paperId: paper.id, series: paper.series, label: part.label, lost: gone, sections });
      }
    }
    const rows = [...lost].map(([id, n]) => ({ id, name: spec.sections[id] ?? id, lost: n })).sort((a, b) => b.lost - a.lost || (a.id < b.id ? -1 : 1));
    const missed = rows[0] ? parts.filter((p) => p.sections.includes(rows[0]!.id)).sort((a, b) => b.lost - a.lost).slice(0, 2) : [];
    topics = { rows, available, lost: rows.reduce((s, r) => s + r.lost, 0), missed: missed.map(({ sections: _s, ...p }) => p) };
  }
  return { key: paperKey(subjectId, component), subjectId, component, subject: spec.name, name: spec.components[component]!.name, scores: scores.slice(-LINE_PAPERS), topics };
}

/** Every paper's figures, the most useful first: enough papers to compare, then the nearest exam, then the most papers. */
function allPapers(input: ObservatoryInput, asOf: string): PaperStudy[] {
  const examIn = (p: PaperStudy) => {
    const day = input.exams.find((e) => e.subject === p.subjectId && e.component === p.component)?.day;
    return day && day >= asOf ? daysBetween(asOf, day) : Infinity;
  };
  const depth = (p: PaperStudy) => (p.topics ? 2 : p.scores.length >= NEED.scoreLine ? 1 : 0);
  return SUBJECTS.flatMap((s) => Object.keys(s.components).map((c) => paperStudy(s.id, c, input, asOf)))
    .map((p) => ({ p, exam: examIn(p) }))
    .sort((a, b) => depth(b.p) - depth(a.p) || (depth(a.p) ? 0 : b.p.scores.length - a.p.scores.length) || (a.exam === b.exam ? 0 : a.exam - b.exam))
    .map((x) => x.p);
}

/**
 * Which subject each part of a stretch of study was for, when Dan didn't pick
 * one in Sanctuary: it comes from the Chronos block at that time. Two subjects
 * at once, or no block, leave it unassigned; time that ran past a block goes
 * with that block when the block covers at least half of the stretch.
 */
export function subjectSpans(span: Span, blocks: readonly BlockView[]): (Span & { subject: string | null })[] {
  const near = blocks.filter((b) => b.start < span.to && b.end > span.from);
  const cuts = [...new Set([span.from, span.to, ...near.flatMap((b) => [b.start, b.end]).filter((t) => t > span.from && t < span.to)])].sort((a, b) => a - b);
  // `undefined` marks time outside every block until the whole stretch is known.
  const parts = cuts.slice(1).map((to, i) => {
    const on = new Set(near.filter((b) => b.start < to && b.end > cuts[i]!).map((b) => b.subject));
    return { from: cuts[i]!, to, subject: on.size === 0 ? undefined : on.size === 1 ? [...on][0]! : null };
  });
  const inside = parts.filter((p) => p.subject !== undefined);
  const only = new Set(inside.map((p) => p.subject)).size === 1 && sumMs(inside) >= (span.to - span.from) / 2 ? inside[0]!.subject! : null;
  const out: (Span & { subject: string | null })[] = [];
  for (const p of parts) {
    const subject = p.subject === undefined ? only : p.subject;
    const last = out[out.length - 1];
    if (last && last.subject === subject) last.to = p.to;
    else out.push({ from: p.from, to: p.to, subject });
  }
  return out;
}

/** The same, as time for each subject. */
export function studySubjects(span: Span, blocks: readonly BlockView[]): Map<string | null, number> {
  const out = new Map<string | null, number>();
  for (const p of subjectSpans(span, blocks)) out.set(p.subject, (out.get(p.subject) ?? 0) + p.to - p.from);
  return out;
}

/* ---------- everything for one week ---------- */

export function observe(input: ObservatoryInput): Observatory {
  const { now, activities } = input;
  const today = dayKey(now);
  const monday = mondayOf(input.day);
  const sunday = addDays(monday, 6);
  const current = monday === mondayOf(today);
  const asOf = current ? today : sunday;
  const week = NAMES.map((_, i) => addDays(monday, i));
  const inWeek = (day: string) => day >= monday && day <= sunday;
  const from = londonInstant(monday, 0);
  const to = londonInstant(addDays(monday, 7), 0);

  const kindOf = (id: string | null | undefined) => (id ? activity(id, activities)?.kind ?? "other" : "revision");
  const isStudy = (id: string | null | undefined) => kindOf(id) === "revision" || kindOf(id) === "paper";

  /* ---------- body: what was logged on each day ---------- */
  const marks: Record<BodyRow["kind"], Set<string>> = { workout: new Set(), stretch: new Set(), run: new Set(), football: new Set() };
  const workoutsById = new Map(input.workouts.map((w) => [w.id, w]));
  for (const e of input.athlete) {
    if (e.at > now) continue;
    const day = dayKey(e.at);
    if (e.kind === "morning" || e.kind === "night") marks.stretch.add(day);
    else if (e.kind === "match") marks.football.add(day);
    else if (e.kind === "workout") {
      const planned = sessionOf(workoutsById.get(e.id) ?? { title: "" });
      // Foam rolling is recovery, so it sits with stretches and is never a training day.
      marks[planned && RUN_SESSIONS.has(planned.id) ? "run" : planned?.id === "recovery" ? "stretch" : "workout"].add(day);
    }
  }
  for (const r of input.results) if (!r.workoutId && r.at <= now && RUN_TESTS.has(r.testId)) marks.run.add(dayKey(r.at));
  const trained = new Set([...marks.workout, ...marks.run, ...marks.football]);
  const rows = (["workout", "stretch", "run", "football"] as const).map((kind): BodyRow => {
    const days = week.map((d) => marks[kind].has(d));
    return { kind, days, count: days.filter(Boolean).length };
  });
  // streak() works on events, so the combined days are handed to it as one kind.
  const asEvents = (days: ReadonlySet<string>, kind: AthleteEvent["kind"]) => [...days].map((d) => ({ id: d, kind, at: londonInstant(d, 720) }));

  /* ---------- focus: each session on the day it started, as on Cockpit ---------- */
  const credited = creditedSpans(input.sessions);
  const days: FocusDay[] = week.map((day, i) => ({ day, name: NAMES[i]!, ms: 0, studyMs: 0, plannedMs: 0, future: day > today, trained: trained.has(day) }));
  const studyByDay = new Map<string, number>();
  const studySpans: (Span & { subject: string | null })[] = [];
  const clockSpans: Span[] = [];
  let sessions = 0;
  let studySessions = 0;
  for (const s of input.sessions) {
    if (kindOf(s.activityId) === "other") continue; // Gym and the like: timed, but not focus.
    const spans = credited.get(s.id) ?? [];
    const ms = sumMs(spans);
    if (ms <= 0) continue;
    const day = dayKey(startedAt(s.events));
    const study = isStudy(s.activityId);
    if (study) studyByDay.set(day, (studyByDay.get(day) ?? 0) + ms);
    clockSpans.push(...spans.filter((x) => x.to > from && x.from < to));
    if (!inWeek(day)) continue;
    sessions++;
    const d = days[dowOf(day)]!;
    d.ms += ms;
    if (study) { d.studyMs += ms; studySessions++; studySpans.push(...spans.map((x) => ({ ...x, subject: s.subject ?? null }))); }
  }

  /* ---------- the plan: focus blocks set before they began, overlaps once, and only the part that has passed ---------- */
  const live = input.blocks.filter((b) => !b.deleted);
  const planned = live.filter((b) => b.start >= from && b.start < to && b.start < now && b.plannedAt <= b.start + PLAN_GRACE_MS && kindOf(b.activityId) !== "other").sort((a, b) => a.start - b.start);
  let reached = -Infinity;
  for (const b of planned) {
    const start = Math.max(b.start, reached);
    const end = Math.min(b.end, now);
    if (end > start) days[dowOf(dayKey(b.start))]!.plannedMs += end - start;
    reached = Math.max(reached, end);
  }

  /* ---------- time of day: real clock times, cut at midnight and every two hours ---------- */
  const heatMap = new Map<number, number[]>();
  for (const span of clockSpans) {
    let at = Math.max(span.from, from);
    const end = Math.min(span.to, to);
    while (at < end) {
      const day = dayKey(at);
      const start = Math.floor(minuteOfDay(at) / WINDOW_MIN) * WINDOW_MIN;
      const next = Math.min(end, Math.max(at + 60_000, londonInstant(day, start + WINDOW_MIN)));
      const row = heatMap.get(start) ?? [0, 0, 0, 0, 0, 0, 0];
      row[dowOf(day)]! += next - at;
      heatMap.set(start, row);
      at = next;
    }
  }
  const used = [...heatMap.keys()];
  const heat: Observatory["focus"]["heat"] = [];
  for (let s = Math.min(360, ...used); s <= Math.max(1200, ...used); s += WINDOW_MIN) heat.push({ start: s, days: heatMap.get(s) ?? [0, 0, 0, 0, 0, 0, 0] });
  const total = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0);
  const loggedDays = days.filter((d) => d.ms > 0).length;
  const top = heat.map((h) => ({ start: h.start, ms: total(h.days), days: h.days.filter((x) => x > 0).length })).sort((a, b) => b.ms - a.ms)[0]!;
  const short = days.filter((d) => d.plannedMs - d.ms > CLOSE_MS).sort((a, b) => b.plannedMs - b.ms - (a.plannedMs - a.ms))[0];

  /* ---------- study ---------- */
  const all = allPapers(input, asOf);
  const paper = all.find((p) => p.key === input.paper) ?? all[0]!;
  const studyBlocks = live.filter((b) => b.subject !== null && isStudy(b.activityId));
  const bySubject = new Map<string | null, number>();
  for (const span of studySpans) for (const [s, ms] of span.subject ? [[span.subject, span.to - span.from] as const] : studySubjects(span, studyBlocks)) bySubject.set(s, (bySubject.get(s) ?? 0) + ms);

  /* ---------- study with and without training, on whole days since the first Athlete log ---------- */
  const last = current ? addDays(today, -1) : sunday;
  const firstLog = input.athlete.map((e) => dayKey(e.at)).sort()[0];
  const windowFrom = [addDays(last, 1 - BODY_WINDOW_DAYS), firstLog ?? addDays(last, 1)].sort()[1]!;
  const groups = { trained: [] as number[], rest: [] as number[] };
  for (const [day, ms] of studyByDay) if (day >= windowFrom && day <= last) groups[trained.has(day) ? "trained" : "rest"].push(ms);
  const group = (xs: number[]) => ({ days: xs.length, meanMs: xs.length ? total(xs) / xs.length : 0 });

  return {
    monday, sunday, current, asOf,
    study: {
      options: SUBJECTS.flatMap((s) => Object.entries(s.components).map(([c, info]) => {
        const key = paperKey(s.id, c);
        return { key, label: `${s.name} · ${info.name}`, papers: all.find((p) => p.key === key)!.scores.length };
      })),
      paper,
      revision: {
        ms: total([...bySubject.values()]), sessions: studySessions,
        rows: [...bySubject].map(([subject, ms]) => ({ subject, ms })).sort((a, b) => Number(a.subject === null) - Number(b.subject === null) || b.ms - a.ms),
      },
      exams: input.exams.flatMap((e): ExamRow[] => (e.day && e.day >= asOf ? [{ subject: subjectById(e.subject)?.name ?? e.subject, name: subjectById(e.subject)?.components[e.component]?.name ?? e.component, day: e.day, days: daysBetween(asOf, e.day) }] : []))
        .sort((a, b) => a.days - b.days),
    },
    focus: {
      days, sessions, loggedDays, heat,
      ms: total(days.map((d) => d.ms)),
      plannedMs: total(days.map((d) => d.plannedMs)),
      heatMs: total(heat.flatMap((h) => h.days)),
      busiest: loggedDays >= NEED.focusDays ? top : null,
      shortest: short ?? null,
      reached: days.filter((d) => d.plannedMs > 0 && d.plannedMs - d.ms <= CLOSE_MS),
    },
    body: {
      rows,
      trainingDays: week.filter((d) => trained.has(d)).length,
      stretchStreak: streak(asEvents(marks.stretch, "morning"), "morning", asOf).current,
      trainingWeeks: streak(asEvents(trained, "workout"), "workout", asOf).current,
      compare: {
        from: windowFrom, to: last, trained: group(groups.trained), rest: group(groups.rest),
        ready: groups.trained.length >= NEED.bodyDays && groups.rest.length >= NEED.bodyDays,
      },
    },
  };
}

/* ---------- headlines ---------- */

const lower = (s: string) => s[0]!.toLowerCase() + s.slice(1);

export const topicHeadline = (p: PaperStudy): string | null => (p.topics?.rows[0] ? `You lost the most marks on ${lower(p.topics.rows[0].name)}.` : null);

export function compareHeadline(c: Observatory["body"]["compare"]): string | null {
  if (!c.ready) return null;
  const diff = c.trained.meanMs - c.rest.meanMs;
  if (Math.abs(diff) < CLOSE_MS) return "You studied about the same on training days.";
  return `You averaged ${hoursInWords(Math.abs(diff))} ${diff > 0 ? "more" : "less"} study on training days.`;
}

export function planHeadline(f: Observatory["focus"], current: boolean): string | null {
  if (f.plannedMs <= 0) return null;
  const gap = f.ms - f.plannedMs;
  const than = current ? "planned so far" : "planned";
  if (Math.abs(gap) <= CLOSE_MS) return `Your focus matched the time you ${current ? "had planned so far" : "planned"}.`;
  return `You logged ${hoursInWords(Math.abs(gap))} ${gap < 0 ? "less" : "more"} focus than ${than}.`;
}

/** The paper whose score rose the most this week, against the sitting before it. */
export function bestRise(input: ObservatoryInput): { paper: PaperStudy; before: Score; after: Score } | null {
  const monday = mondayOf(input.day);
  const today = dayKey(input.now);
  const sunday = addDays(monday, 6);
  let best: { paper: PaperStudy; before: Score; after: Score } | null = null;
  for (const paper of allPapers(input, sunday < today ? sunday : today)) {
    const [before, after] = paper.scores.slice(-2);
    if (!before || !after || after.on < monday || after.pct <= before.pct) continue;
    if (!best || after.pct - before.pct > best.after.pct - best.before.pct) best = { paper, before, after };
  }
  return best;
}

/* ---------- next week's suggestions ---------- */

export interface Suggestion extends Idea {
  /** True when a block Dan already planned fits, so there is nothing to add. */
  planned: boolean;
}

const REVISION = ACTIVITIES[0]!.id;
const PAPER = ACTIVITIES[1]!.id;
const RETRY_MIN = 30;
const REVISE_MIN = 50;
/** Where a block can go when the routine has no slot for it: after lessons on weekdays, daytime at weekends. */
const FREE_HOURS = { weekday: [1020, 1230], weekend: [540, 1080] } as const;

/**
 * Up to three blocks for the week after the one shown: redo the questions the
 * weakest topic cost, sit a timed paper for the nearest exam, and revise the
 * subject with the least time. Each goes in a block Dan already planned, else
 * a matching slot in the weekly routine, else a free gap. Empty once that week has passed.
 */
export function nextWeek(input: ObservatoryInput, o: Observatory): Suggestion[] {
  const today = dayKey(input.now);
  const days = NAMES.map((_, i) => addDays(o.monday, 7 + i)).filter((d) => d > today);
  if (!days.length) return [];
  const blocks = input.blocks.filter((b) => !b.deleted);
  const kindOf = (id: string | null) => (id ? activity(id, input.activities)?.kind : undefined);
  const out: Suggestion[] = [];
  const taken = new Set<string>();
  const busy = (day: string, start: number, min: number) => {
    const from = londonInstant(day, start);
    const to = londonInstant(day, start + min);
    return blocks.some((b) => b.start < to && b.end > from) || out.some((s) => s.day === day && s.start < start + min && s.start + s.min > start);
  };

  const place = (kind: "revision" | "paper", subject: string, min: number, text: string) => {
    const activityId = kind === "paper" ? PAPER : REVISION;
    const add = (s: Pick<Suggestion, "day" | "start" | "min" | "planned">) => { out.push({ ...s, activityId, subject, text }); };
    // Spread the three over different days where that is possible.
    const order = [...days].sort((a, b) => Number(out.some((s) => s.day === a)) - Number(out.some((s) => s.day === b)) || (a < b ? -1 : 1));
    for (const day of order) {
      const b = blocks.find((x) => !taken.has(x.id) && dayKey(x.start) === day && x.subject === subject && kindOf(x.activityId) === kind);
      if (!b) continue;
      taken.add(b.id);
      return add({ day, start: minuteOfDay(b.start), min: Math.round((b.end - b.start) / 60_000), planned: true });
    }
    for (const day of order) {
      const slot = (input.template[dowOf(day)] ?? []).find((s) => s.subject === subject && kindOf(s.activityId) === kind && s.end - s.start >= Math.min(min, RETRY_MIN) && !busy(day, s.start, s.end - s.start));
      if (slot) return add({ day, start: slot.start, min: Math.min(min, slot.end - slot.start), planned: false });
    }
    for (const day of order) {
      const [first, end] = dowOf(day) < 5 ? FREE_HOURS.weekday : FREE_HOURS.weekend;
      const routine = input.template[dowOf(day)] ?? [];
      for (let start: number = first; start + min <= end; start += 30) {
        if (!busy(day, start, min) && !routine.some((s) => s.start < start + min && s.end > start)) return add({ day, start, min, planned: false });
      }
    }
  };

  const weakest = o.study.paper.topics?.rows[0];
  if (weakest) place("revision", o.study.paper.subject, RETRY_MIN, `Retry the ${lower(weakest.name)} questions you lost marks on.`);
  const exam = o.study.exams[0];
  if (exam) {
    const marks = SUBJECTS.find((s) => s.name === exam.subject)?.components;
    // The boards allow 90 minutes for 75 marks, 2 hours for 100 and 2.5 hours for 140.
    const worth = Object.values(marks ?? {}).find((c) => c.name === exam.name)?.marks ?? 100;
    place("paper", exam.subject, worth <= 75 ? 90 : worth <= 100 ? 120 : 150, `Sit a timed ${exam.name} paper.`);
  }
  const studied = new Map(o.study.revision.rows.map((r) => [r.subject, r.ms]));
  if (o.study.revision.rows.some((r) => r.subject !== null)) {
    const least = SUBJECTS.map((s) => ({ name: s.name, ms: studied.get(s.name) ?? 0 })).sort((a, b) => a.ms - b.ms)[0]!;
    place("revision", least.name, REVISE_MIN, `Revise ${least.name}, your least studied subject this week.`);
  }
  return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.start - b.start));
}

/** The next free revision block inside a two-hour window over the coming week, or null when it is always busy. */
export function ideaInWindow(input: ObservatoryInput, o: Observatory, start: number): Idea | null {
  const today = dayKey(input.now);
  const subject = o.study.paper.topics ? o.study.paper.subject : null;
  for (let i = 1; i <= 7; i++) {
    const day = addDays(today, i);
    const from = londonInstant(day, start);
    const to = londonInstant(day, start + REVISE_MIN);
    if (input.blocks.some((b) => !b.deleted && b.start < to && b.end > from)) continue;
    const routine = (input.template[dowOf(day)] ?? []).filter((s) => s.start < start + REVISE_MIN && s.end > start);
    // A routine slot in the way is fine when it is study time anyway.
    if (routine.some((s) => activity(s.activityId ?? "", input.activities)?.kind !== "revision")) continue;
    return { day, start, min: REVISE_MIN, activityId: REVISION, subject: subject ?? routine[0]?.subject ?? null, text: "Revise in your busiest focus window." };
  }
  return null;
}
