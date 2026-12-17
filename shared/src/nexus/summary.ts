/**
 * Nexus's weekly summary and gentle nudges (R5, D-017, D-057).
 *
 * Both are worked out by Nexus Core from figures the app already has, so they
 * work with the language layer off. With it on, the weekly summary's figures
 * (numbers, topic and exam names only, all level 3 in R5) can be sent to be
 * written up in Nexus's voice; the nudges never leave the device.
 *
 * Nudges follow R5's rules: at most two a day, never before 08:00 or after
 * 22:30, never about streaks or other people, and each one only once a day.
 */
import { addDays } from "../chronos";
import { dayKey } from "../day";
import { daysBetween } from "../academy/revision";
import type { AthleteEvent } from "../progression/facts";
import type { XpWindow } from "../xp";

export interface WeekFacts {
  /** First and last London day of the week (Monday to Sunday). */
  from: string;
  to: string;
  focusMinutes: number;
  focusDays: number;
  bestDay: { day: string; minutes: number } | null;
  blocksPlanned: number;
  blocksKept: number;
  papersLogged: number;
  topicsRevised: number;
  workouts: number;
  morningStretches: number;
  nightStretches: number;
  xpGained: number;
  levelBefore: number;
  levelAfter: number;
  /** Up to three "Revise next" topic titles. */
  neglected: string[];
  nextExam: { name: string; day: string; daysAway: number } | null;
}

/** Monday of the week containing `day`. */
export function weekStart(day: string): string {
  const dow = new Date(`${day}T12:00:00Z`).getUTCDay();
  return addDays(day, -((dow + 6) % 7));
}

export interface WeekInput {
  from: string;
  /** Focus per London day in ms (timer's focusByDay). */
  focusByDay: ReadonlyMap<string, number>;
  /** Blocks not deleted. */
  blocks: readonly { id: string; start: number }[];
  /** IDs of blocks that earned "plan kept" (xp's plansKept). */
  kept: readonly string[];
  /** Days (or null) of fully logged paper attempts. */
  paperDays: readonly (string | null)[];
  /** Days of revision ticks. */
  tickDays: readonly string[];
  athlete: readonly AthleteEvent[];
  xp: XpWindow;
  neglected: readonly string[];
  /** Upcoming exams, any order, with a display name. */
  exams: readonly { name: string; day: string | null }[];
  today: string;
}

export function weekFacts(w: WeekInput): WeekFacts {
  const to = addDays(w.from, 6);
  const inWeek = (day: string | null) => !!day && day >= w.from && day <= to;
  let focusMs = 0;
  let focusDays = 0;
  let bestDay: WeekFacts["bestDay"] = null;
  for (const [day, ms] of w.focusByDay) {
    if (!inWeek(day) || ms <= 0) continue;
    focusMs += ms;
    focusDays++;
    const minutes = Math.round(ms / 60_000);
    if (!bestDay || minutes > bestDay.minutes) bestDay = { day, minutes };
  }
  const weekBlocks = w.blocks.filter((b) => inWeek(dayKey(b.start)));
  const kept = new Set(w.kept);
  const ath = w.athlete.filter((e) => inWeek(dayKey(e.at)));
  const next = w.exams
    .filter((e): e is { name: string; day: string } => !!e.day && e.day >= w.today)
    .sort((a, b) => (a.day < b.day ? -1 : 1))[0];
  return {
    from: w.from,
    to,
    focusMinutes: Math.round(focusMs / 60_000),
    focusDays,
    bestDay,
    blocksPlanned: weekBlocks.length,
    blocksKept: weekBlocks.filter((b) => kept.has(b.id)).length,
    papersLogged: w.paperDays.filter(inWeek).length,
    topicsRevised: w.tickDays.filter(inWeek).length,
    workouts: ath.filter((e) => e.kind === "workout").length,
    morningStretches: ath.filter((e) => e.kind === "morning").length,
    nightStretches: ath.filter((e) => e.kind === "night").length,
    xpGained: w.xp.gained,
    levelBefore: w.xp.levelBefore,
    levelAfter: w.xp.levelAfter,
    neglected: w.neglected.slice(0, 3),
    nextExam: next ? { name: next.name, day: next.day, daysAway: daysBetween(w.today, next.day) } : null,
  };
}

const hm = (min: number) => (min >= 60 ? `${Math.floor(min / 60)}h ${String(min % 60).padStart(2, "0")}m` : `${min}m`);
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Nexus Core's weekly summary: short plain lines, no AI needed. */
export function weeklySummary(f: WeekFacts): string[] {
  const lines: string[] = [];
  lines.push(
    f.focusMinutes > 0
      ? `${hm(f.focusMinutes)} of focus across ${plural(f.focusDays, "day")}${f.bestDay ? `, most on ${weekday(f.bestDay.day)} (${hm(f.bestDay.minutes)})` : ""}.`
      : "No focus time logged this week. A quiet week is allowed.",
  );
  if (f.blocksPlanned > 0) lines.push(`${f.blocksKept} of ${plural(f.blocksPlanned, "planned block")} kept.`);
  const academy = [f.papersLogged && plural(f.papersLogged, "paper"), f.topicsRevised && plural(f.topicsRevised, "topic tick")].filter(Boolean);
  if (academy.length) lines.push(`Academy: ${academy.join(", ")}.`);
  const body = [f.workouts && plural(f.workouts, "workout"), f.morningStretches && `${f.morningStretches} morning`, f.nightStretches && `${f.nightStretches} night`].filter(Boolean);
  if (body.length) lines.push(`Athlete: ${body.join(", ")}${f.morningStretches || f.nightStretches ? " stretches" : ""}.`);
  lines.push(`+${f.xpGained} XP${f.levelAfter > f.levelBefore ? `, level ${f.levelBefore} → ${f.levelAfter}` : ""}.`);
  if (f.neglected.length) lines.push(`Worth a look next: ${f.neglected.join(", ")}.`);
  if (f.nextExam) lines.push(`${f.nextExam.name} is ${plural(f.nextExam.daysAway, "day")} away.`);
  return lines;
}

const weekday = (day: string) => new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" }).format(new Date(`${day}T12:00:00Z`));

/** The Worker's check that weekly figures are only numbers and short names, nothing else. */
export function checkWeekFacts(input: unknown): WeekFacts | null {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return null;
  const o = input as Record<string, unknown>;
  const nums = ["focusMinutes", "focusDays", "blocksPlanned", "blocksKept", "papersLogged", "topicsRevised", "workouts", "morningStretches", "nightStretches", "xpGained", "levelBefore", "levelAfter"];
  const keys = ["from", "to", "bestDay", "neglected", "nextExam", ...nums];
  if (Object.keys(o).length !== keys.length || !keys.every((k) => k in o)) return null;
  const day = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const small = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 100_000;
  if (!day(o.from) || !day(o.to) || !nums.every((k) => small(o[k]))) return null;
  const best = o.bestDay as Record<string, unknown> | null;
  if (best !== null && (typeof best !== "object" || Object.keys(best).length !== 2 || !day(best.day) || !small(best.minutes))) return null;
  if (!Array.isArray(o.neglected) || o.neglected.length > 3 || !o.neglected.every((t) => typeof t === "string" && t.length <= 120)) return null;
  const ex = o.nextExam as Record<string, unknown> | null;
  if (ex !== null && (typeof ex !== "object" || Object.keys(ex).length !== 3 || typeof ex.name !== "string" || ex.name.length > 60 || !day(ex.day) || !small(ex.daysAway))) return null;
  return o as unknown as WeekFacts;
}

/* ---------- nudges ---------- */

export interface Nudge {
  /** Stable per day, so the same nudge is never shown twice in a day. */
  id: string;
  text: string;
  /** A command Dan can accept with one tap; it goes through Nexus like anything he says. */
  command?: string;
}

export const NUDGES_PER_DAY = 2;

export interface NudgeInput {
  now: number;
  /** London minutes after midnight now. */
  minute: number;
  /** Nudge IDs already shown today. */
  shown: readonly string[];
  athlete: readonly AthleteEvent[];
  /** The top "Revise next" topic title, if any. */
  topTopic: string | null;
  nextExam: { name: string; day: string } | null;
  /** Revision or past paper blocks planned for today. */
  studyBlocksToday: number;
  focusMinutesToday: number;
}

/** Up to two gentle, optional nudges for now. Empty outside 08:00–22:30. */
export function nudges(n: NudgeInput): Nudge[] {
  const today = dayKey(n.now);
  if (n.minute < 8 * 60 || n.minute > 22 * 60 + 30) return [];
  const room = NUDGES_PER_DAY - n.shown.length;
  if (room <= 0) return [];
  const out: Nudge[] = [];
  const week = n.athlete.filter((e) => dayKey(e.at) > addDays(today, -7) && dayKey(e.at) < today);
  const doneToday = (kind: AthleteEvent["kind"]) => n.athlete.some((e) => e.kind === kind && dayKey(e.at) === today);
  // Only for a habit Dan already has (three of the last seven days), and never mentioning a streak.
  const habit = (kind: AthleteEvent["kind"]) => new Set(week.filter((e) => e.kind === kind).map((e) => dayKey(e.at))).size >= 3;

  if (n.minute < 11 * 60 && habit("morning") && !doneToday("morning")) {
    out.push({ id: `${today}:morning`, text: "Morning stretch is open whenever you're ready.", command: "morning stretch done" });
  }
  if (n.nextExam && n.topTopic && n.studyBlocksToday === 0 && n.focusMinutesToday === 0 && n.minute >= 12 * 60 && n.minute <= 19 * 60) {
    const days = daysBetween(today, n.nextExam.day);
    if (days >= 0 && days <= 28) {
      out.push({ id: `${today}:revise`, text: `${n.nextExam.name} is ${days === 1 ? "tomorrow" : `${days} days out`}. ${n.topTopic} tops Revise next, if you want a block.` });
    }
  }
  if (n.minute >= 21 * 60 && habit("night") && !doneToday("night")) {
    out.push({ id: `${today}:night`, text: "Night stretch is still open, if you want it.", command: "night stretch done" });
  }
  return out.filter((x) => !n.shown.includes(x.id)).slice(0, room);
}
