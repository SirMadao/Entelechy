/**
 * The weekly review: one week worked out from records the app already
 * keeps. Nothing is stored and nothing new is asked of Dan. "Slipped" only
 * ever means "planned, its time has passed, and nothing was recorded".
 */
import { attemptTotal, paperName, type AttemptView, type PaperView } from "./academy/papers";
import type { Tick } from "./academy/revision";
import { subject as subjectById, topicTitle } from "./academy/subjects";
import { streak, type Streak, type StretchKind, type Workout } from "./athlete";
import { activity, addDays, blockTitle, londonInstant, minuteOfDay, mondayOf, showClock, type Activity, type BlockView } from "./chronos";
import { dayKey } from "./day";
import { session as planSession, weekPlan, type PlanMode } from "./plans";
import type { AthleteEvent, ProgSession, QuestStatus } from "./progression";
import { creditedSpans, startedAt, type Span } from "./timer";
import { todosForWeek, type Todo } from "./todos";
import { PLAN_GRACE_MS, PLAN_KEPT_SHARE, xpBetween, type XpGain, type XpWindow } from "./xp";

/** The training plan as it stands began on this day (D-073); earlier days are never called missed. */
export const TRAINING_PLAN_FROM = "2026-12-23";

const SHORT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

export interface ReviewInput {
  /** Any day of the week to review. */
  day: string;
  now: number;
  /** Finished sessions, plus a running one as `liveSession` makes it. Discarded sessions left out. */
  sessions: readonly ProgSession[];
  activities: readonly Activity[];
  blocks: readonly BlockView[];
  papers: readonly PaperView[];
  attempts: readonly AttemptView[];
  ticks: readonly Tick[];
  workouts: readonly Workout[];
  /** Stretches, workouts and matches (`loadAthlete`). */
  athlete: readonly AthleteEvent[];
  planMode: PlanMode;
  todos: readonly Todo[];
  quests: readonly QuestStatus[];
  ledger: readonly XpGain[];
}

export interface ReviewDay {
  day: string;
  name: string;
  studyMs: number;
  practiceMs: number;
  future: boolean;
}

/** One day of a habit or the training plan. "none": nothing was expected of it. */
export type DayMark = "done" | "missed" | "open" | "none";

export type SlipArea = "study" | "practice" | "training" | "todo" | "quest";
export interface Slip {
  area: SlipArea;
  title: string;
  /** When it was planned, or how far it got. */
  detail: string;
}

export interface WeekReview {
  monday: string;
  sunday: string;
  /** The week holding today: its later days are still to come. */
  current: boolean;
  days: ReviewDay[];
  focus: {
    ms: number;
    studyMs: number;
    practiceMs: number;
    /** Timed, but not focus: gym, stretches, reading. Cockpit's total includes it. */
    otherMs: number;
    /** Days with any focus. */
    activeDays: number;
    /** The week before; for the current week, only up to this day and time. */
    beforeMs: number;
    byActivity: { name: string; colour: string; ms: number }[];
  };
  /** Study and practice blocks whose time has passed. */
  plan: { due: number; done: number };
  topics: { subject: string; titles: string[] }[];
  papers: { name: string; scored: number; available: number }[];
  training: {
    days: { name: string; title: string; mark: DayMark }[];
    /** Planned training days so far, and how many were done. */
    due: number;
    done: number;
    workouts: { day: string; title: string; minutes: number | null }[];
  };
  stretches: { kind: StretchKind; days: DayMark[]; done: number; streak: Streak }[];
  workoutStreak: Streak;
  todos: { done: number };
  quests: { done: number; total: number };
  xp: XpWindow;
  slipped: Slip[];
}

const sumMs = (spans: readonly Span[]) => spans.reduce((s, x) => s + x.to - x.from, 0);
const overlap = (spans: readonly Span[], from: number, to: number) =>
  spans.reduce((s, x) => s + Math.max(0, Math.min(x.to, to) - Math.max(x.from, from)), 0);
const dow = (day: string) => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
const dayName = (day: string) => SHORT_DAYS[dow(day)]!;

export function weekReview(input: ReviewInput): WeekReview {
  const { now, activities } = input;
  const today = dayKey(now);
  const monday = mondayOf(input.day);
  const sunday = addDays(monday, 6);
  const current = monday === mondayOf(today);
  const week = SHORT_DAYS.map((_, i) => addDays(monday, i));
  const inWeek = (day: string) => day >= monday && day <= sunday;
  const from = londonInstant(monday, 0);
  const to = londonInstant(addDays(monday, 7), 0);

  /* ---------- focus: each session on the day it started, as on Cockpit ---------- */
  const credited = creditedSpans(input.sessions);
  const isPractice = (id: string | null | undefined) => !!id && activity(id, activities)?.kind === "practice";
  const days: ReviewDay[] = week.map((day) => ({ day, name: dayName(day), studyMs: 0, practiceMs: 0, future: day > today }));
  const byActivity = new Map<string, { name: string; colour: string; ms: number }>();
  const cutoff = current ? londonInstant(addDays(today, -7), minuteOfDay(now)) : from;
  let beforeMs = 0;
  let otherMs = 0;
  for (const s of input.sessions) {
    const spans = credited.get(s.id) ?? [];
    const day = dayKey(startedAt(s.events));
    // Gym, stretches and the like are timed but are not focus, as in Observatory, which shows this review.
    if (s.activityId && activity(s.activityId, activities)?.kind === "other") {
      if (inWeek(day)) otherMs += sumMs(spans);
      continue;
    }
    if (day >= addDays(monday, -7) && day < monday) beforeMs += current ? overlap(spans, -Infinity, cutoff) : sumMs(spans);
    if (!inWeek(day)) continue;
    const ms = sumMs(spans);
    if (ms <= 0) continue;
    days[dow(day)]![isPractice(s.activityId) ? "practiceMs" : "studyMs"] += ms;
    const act = s.activityId ? activity(s.activityId, activities) : undefined;
    const name = act?.name ?? "Focus";
    const row = byActivity.get(name) ?? { name, colour: act?.colour ?? "#51deff", ms: 0 };
    row.ms += ms;
    byActivity.set(name, row);
  }
  const studyMs = days.reduce((s, d) => s + d.studyMs, 0);
  const practiceMs = days.reduce((s, d) => s + d.practiceMs, 0);

  const slipped: Slip[] = [];

  /* ---------- planned blocks: study and practice only, since those are what the timer records ---------- */
  const spans = [...credited.values()].flat().filter((s) => s.to > from && s.from < to + 86_400_000);
  const plan = { due: 0, done: 0 };
  const missedBlocks = new Map<string, { area: SlipArea; times: string[] }>();
  for (const b of input.blocks) {
    if (b.deleted || b.start < from || b.start >= to || b.end > now || b.plannedAt > b.start + PLAN_GRACE_MS) continue;
    const kind = activity(b.activityId, activities)?.kind ?? "other";
    if (kind === "other") continue;
    plan.due++;
    const ms = overlap(spans, b.start, b.end);
    if (ms >= PLAN_KEPT_SHARE * (b.end - b.start)) { plan.done++; continue; }
    const title = blockTitle(b, activities);
    const row = missedBlocks.get(title) ?? { area: kind === "practice" ? "practice" : "study", times: [] };
    const got = Math.floor(ms / 60_000);
    row.times.push(`${dayName(dayKey(b.start))} ${showClock(minuteOfDay(b.start))}${got > 0 ? ` (${got} of ${Math.round((b.end - b.start) / 60_000)} min)` : ""}`);
    missedBlocks.set(title, row);
  }
  for (const [title, row] of missedBlocks) slipped.push({ area: row.area, title, detail: row.times.join(", ") });
  slipped.sort((a, b) => Number(a.area === "practice") - Number(b.area === "practice"));

  /* ---------- Academy ---------- */
  const topics = new Map<string, Set<string>>();
  for (const t of input.ticks) if (inWeek(t.on)) topics.set(t.subject, (topics.get(t.subject) ?? new Set()).add(t.topic));
  const papersById = new Map(input.papers.map((p) => [p.id, p]));
  const papers: WeekReview["papers"] = [];
  for (const a of input.attempts) {
    const paper = papersById.get(a.paperId);
    if (!paper || paper.deleted || a.deleted || !inWeek(a.satOn ?? dayKey(a.createdAt))) continue;
    const t = attemptTotal(paper, a);
    if (t.available > 0) papers.push({ name: paperName(paper), scored: t.scored, available: t.available });
  }

  /* ---------- Athlete ---------- */
  const athlete = input.athlete.filter((e) => e.at <= now);
  const lastDay = current ? today : sunday;
  const matchDays = athlete.filter((e) => e.kind === "match").map((e) => dayKey(e.at));
  const trainingDays = weekPlan(input.workouts, lastDay, input.planMode, matchDays).days.map((d, i) => {
    const day = week[i]!;
    const title = d.session ? planSession(d.session)?.title ?? "Training" : d.kind === "football" ? "Football" : "Rest";
    const mark: DayMark = d.kind === "rest" ? "none" : d.done ? "done" : day < TRAINING_PLAN_FROM ? "none" : day < today ? "missed" : "open";
    return { name: dayName(day), title, mark };
  });
  const missedTraining = trainingDays.filter((d) => d.mark === "missed");
  // One line for the week: "Mon Football armour, Wed Speed and power".
  if (missedTraining.length) {
    slipped.push({ area: "training", title: "Workouts not logged", detail: missedTraining.map((d) => `${d.name} ${d.title.split(" · ")[0]}`).join(", ") });
  }

  const stretches = (["morning", "night"] as const).map((kind) => {
    const mine = athlete.filter((e) => e.kind === kind);
    const done = new Set(mine.map((e) => dayKey(e.at)));
    // Days before Dan first logged this stretch were never missed.
    const first = [...done].sort()[0];
    const marks = week.map((day): DayMark => (done.has(day) ? "done" : day >= today ? "open" : first !== undefined && day > first ? "missed" : "none"));
    const missed = week.filter((_, i) => marks[i] === "missed");
    if (missed.length) slipped.push({ area: "training", title: kind === "morning" ? "Morning stretch" : "Night stretch", detail: `Not logged ${missed.map(dayName).join(", ")}` });
    return { kind, days: marks, done: marks.filter((m) => m === "done").length, streak: streak(athlete, kind, lastDay) };
  });

  /* ---------- to-dos and quests ---------- */
  for (const t of todosForWeek(input.todos, monday, today).items) {
    if (t.doneAt === null) slipped.push({ area: "todo", title: t.title, detail: current ? "Still on this week's list" : "Left on the week's list" });
  }
  for (const t of input.todos) {
    if (t.list === "day" && t.doneAt === null && inWeek(t.on) && t.on < today) slipped.push({ area: "todo", title: t.title, detail: `From ${dayName(t.on)}, still to do` });
  }
  const quests = input.quests.filter((q) => q.week === monday && (q.state === "active" || q.state === "complete" || q.state === "missed"));
  for (const q of quests) {
    if (q.state !== "complete") slipped.push({ area: "quest", title: q.name, detail: `${q.have} of ${q.need} ${q.unit}${q.state === "active" ? " so far" : ""}` });
  }

  return {
    monday, sunday, current, days, topics: [...topics].map(([id, codes]) => {
      const spec = subjectById(id);
      return { subject: spec?.name ?? id, titles: [...codes].map((c) => (spec && topicTitle(spec, c)) || c) };
    }),
    focus: {
      ms: studyMs + practiceMs, studyMs, practiceMs, otherMs, beforeMs,
      activeDays: days.filter((d) => d.studyMs + d.practiceMs > 0).length,
      byActivity: [...byActivity.values()].sort((a, b) => b.ms - a.ms),
    },
    plan, papers,
    training: {
      days: trainingDays,
      due: trainingDays.filter((d) => d.mark === "done" || d.mark === "missed").length,
      done: trainingDays.filter((d) => d.mark === "done").length,
      workouts: input.workouts.filter((w) => w.at <= now && inWeek(dayKey(w.at))).map((w) => ({ day: dayName(dayKey(w.at)), title: w.title, minutes: w.minutes ?? null })),
    },
    stretches,
    workoutStreak: streak(athlete, "workout", lastDay),
    todos: { done: input.todos.filter((t) => t.doneAt !== null && t.doneAt >= from && t.doneAt < to).length },
    quests: { done: quests.filter((q) => q.state === "complete").length, total: quests.length },
    xp: xpBetween(input.ledger, from, to),
    slipped,
  };
}
