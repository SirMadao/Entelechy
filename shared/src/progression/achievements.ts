/**
 * Achievements (D-054): one-off, dated milestones that link to what earned
 * them. They give no XP, so XP keeps measuring effort (D-026), and like
 * titles they are worked out from records, so a deleted record takes its
 * achievement back (D-029).
 */
import { SUBJECTS, subject } from "../academy/subjects";
import type { ExamDate } from "../academy/revision";
import { dayKey } from "../day";
import { londonInstant, minuteOfDay } from "../chronos";
import type { XpGain } from "../xp";
import {
  athleteAmounts, CHESS_ACTIVITY, markedAt, minutes, piecesByDay, PIANO_ACTIVITY, reachedAt, total, weekOf, type Facts,
} from "./facts";
import type { QuestStatus } from "./quests";
import { sweeps } from "./quests";
import { xpForLevel, xpReachedAt, type TitleStatus } from "./titles";

export type AchievementGroup = "focus" | "academy" | "planning" | "progression" | "practice" | "athlete";

export interface AchievementStatus {
  id: string;
  name: string;
  group: AchievementGroup;
  description: string;
  earnedAt: number | null;
  /** The record that earned it (a session, attempt or block ID), when there is one. */
  ref?: string;
  progress?: { have: number; need: number };
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const nth = (times: readonly number[], n: number) => (times.length >= n ? [...times].sort((a, b) => a - b)[n - 1]! : null);
const count = (have: number, need: number) => ({ have: Math.min(have, need), need });

export function achievementStatuses(
  facts: Facts,
  ledger: readonly XpGain[],
  quests: readonly QuestStatus[],
  titles: readonly TitleStatus[],
  exams: readonly ExamDate[],
): AchievementStatus[] {
  const out: AchievementStatus[] = [];
  const add = (a: AchievementStatus) => out.push(a);
  const done = facts.sessions.filter((s) => !s.live);

  /* ---------- focus ---------- */
  const firstAt = (list: typeof done) => list[0] ? { earnedAt: list[0].end, ref: list[0].id } : { earnedAt: null };
  add({ id: "first-light", name: "First Light", group: "focus", description: "Finish your first focus session", ...firstAt(done) });
  add({ id: "hour-of-power", name: "Hour of Power", group: "focus", description: "Focus for 60 minutes in one session", ...firstAt(done.filter((s) => s.creditedMs >= HOUR)) });
  add({ id: "deep-dive", name: "Deep Dive", group: "focus", description: "Confirm a session of 3 hours or more", ...firstAt(done.filter((s) => s.creditedMs >= 3 * HOUR && s.confirmed)) });
  const byWeek = new Map<string, { at: number; amount: number }[]>();
  for (const p of piecesByDay(facts.pieces)) {
    const w = weekOf(p.from);
    byWeek.set(w, [...(byWeek.get(w) ?? []), { at: p.to, amount: (p.to - p.from) / MIN }]);
  }
  const marathons = [...byWeek.values()].map((a) => reachedAt(a, 20 * 60)).filter((t): t is number => t !== null);
  const bestWeek = Math.max(0, ...[...byWeek.values()].map((a) => total(a) / 60));
  add({ id: "marathon-week", name: "Marathon Week", group: "focus", description: "Focus for 20 hours in one week (Monday to Sunday)", earnedAt: nth(marathons, 1), progress: count(Math.floor(bestWeek), 20) });
  const focus = minutes(facts.pieces);
  const hours = Math.floor(total(focus) / 60);
  add({ id: "century", name: "Century", group: "focus", description: "Focus for 100 hours in all", earnedAt: reachedAt(focus, 100 * 60), progress: count(hours, 100) });
  add({ id: "thousand", name: "Thousand", group: "focus", description: "Focus for 1,000 hours in all", earnedAt: reachedAt(focus, 1000 * 60), progress: count(hours, 1000) });
  const real = done.filter((s) => s.creditedMs >= 15 * MIN);
  add({ id: "early-bird", name: "Early Bird", group: "focus", description: "Start a session of 15 minutes or more between 04:00 and 07:00", ...firstAt(real.filter((s) => { const m = minuteOfDay(s.start); return m >= 240 && m < 420; })) });
  add({ id: "night-owl", name: "Night Owl", group: "focus", description: "Start a session of 15 minutes or more after 22:00", ...firstAt(real.filter((s) => { const m = minuteOfDay(s.start); return m >= 22 * 60 || m < 240; })) });

  /* ---------- academy ---------- */
  const logged = facts.logged;
  const loggedTimes = logged.map((l) => l.at);
  add({ id: "first-paper", name: "First Paper", group: "academy", description: "Fully log your first past paper", earnedAt: nth(loggedTimes, 1), ...(logged[0] ? { ref: logged[0].attemptId } : {}) });
  for (const n of [10, 25, 50]) {
    add({ id: `paper-mill-${n}`, name: n === 10 ? "Paper Mill" : n === 25 ? "Paper Mill II" : "Paper Mill III", group: "academy", description: `Fully log ${n} past papers`, earnedAt: nth(loggedTimes, n), progress: count(logged.length, n) });
  }
  const timed = logged.filter((l) => l.condition === "timed").map((l) => l.at);
  add({ id: "timed-warrior", name: "Timed Warrior", group: "academy", description: "Fully log 10 papers sat under timed conditions", earnedAt: nth(timed, 10), progress: count(timed.length, 10) });

  for (const spec of SUBJECTS) {
    const comps = Object.keys(spec.components);
    const firstPerComp = comps.map((c) => logged.find((l) => l.subject === spec.id && l.component === c)?.at ?? null);
    const have = firstPerComp.filter((t) => t !== null).length;
    add({
      id: `full-set:${spec.id}`, name: `Full Set: ${spec.name}`, group: "academy", description: `Fully log every ${spec.name} paper (${comps.join(", ")}) at least once`,
      earnedAt: have === comps.length ? Math.max(...(firstPerComp as number[])) : null, progress: count(have, comps.length),
    });

    // Topic Hunter: every topic has had a mark entered on a question about it.
    const firstSeen = new Map<string, number>();
    const papers = new Map(facts.papers.map((p) => [p.id, p]));
    for (const a of facts.attempts) {
      const paper = papers.get(a.paperId)!;
      if (paper.subject !== spec.id) continue;
      for (const part of paper.parts) {
        const at = markedAt(a, part.label);
        if (at === null) continue;
        for (const code of part.topics) if (!firstSeen.has(code) || firstSeen.get(code)! > at) firstSeen.set(code, at);
      }
    }
    const codes = spec.topics.map((t) => t[0]);
    const seen = codes.filter((c) => firstSeen.has(c));
    add({
      id: `topic-hunter:${spec.id}`, name: `Topic Hunter: ${spec.name}`, group: "academy", description: `Answer past paper questions on every ${spec.name} topic`,
      earnedAt: seen.length === codes.length ? Math.max(...seen.map((c) => firstSeen.get(c)!)) : null, progress: count(seen.length, codes.length),
    });
  }

  // Comeback: a re-sit of the same paper at least 15 points higher than the sitting before it.
  let comeback: { at: number; ref: string } | null = null;
  const sittings = new Map<string, typeof logged>();
  for (const l of logged.filter((x) => x.condition !== "help")) sittings.set(l.paperId, [...(sittings.get(l.paperId) ?? []), l]);
  for (const list of sittings.values()) {
    for (let i = 1; i < list.length; i++) {
      if (list[i]!.share - list[i - 1]!.share >= 0.15 - 1e-9 && (!comeback || list[i]!.at < comeback.at)) comeback = { at: list[i]!.at, ref: list[i]!.attemptId };
    }
  }
  add({ id: "comeback", name: "Comeback", group: "academy", description: "Re-sit a paper and score 15 percentage points more than last time", earnedAt: comeback?.at ?? null, ...(comeback ? { ref: comeback.ref } : {}) });

  // All Three: a paper in every subject within one week.
  let allThree: number | null = null;
  const subjectsByWeek = new Map<string, Map<string, number>>();
  for (const l of logged) {
    const w = weekOf(l.at);
    const m = subjectsByWeek.get(w) ?? new Map<string, number>();
    if (!m.has(l.subject)) m.set(l.subject, l.at);
    subjectsByWeek.set(w, m);
    if (m.size === SUBJECTS.length && allThree === null) allThree = l.at;
  }
  add({ id: "all-three", name: "All Three", group: "academy", description: "Fully log a paper in every subject in the same week", earnedAt: allThree });

  // Clean Part: full marks on a part worth 6 or more.
  let clean: { at: number; ref: string } | null = null;
  const paperById = new Map(facts.papers.map((p) => [p.id, p]));
  for (const a of facts.attempts) {
    for (const part of paperById.get(a.paperId)!.parts) {
      if (part.marks < 6 || a.marks[part.label] !== part.marks) continue;
      const at = markedAt(a, part.label)!;
      if (!clean || at < clean.at) clean = { at, ref: a.id };
    }
  }
  add({ id: "clean-part", name: "Clean Part", group: "academy", description: "Score full marks on a question part worth 6 marks or more", earnedAt: clean?.at ?? null, ...(clean ? { ref: clean.ref } : {}) });

  const mapped = facts.papers.map((p) => p.createdAt);
  add({ id: "mapmaker", name: "Mapmaker", group: "academy", description: "Map 10 past papers", earnedAt: nth(mapped, 10), progress: count(mapped.length, 10) });

  // Prepared: five sittings of one paper before its exam.
  let prepared: number | null = null;
  let mostBefore = 0;
  for (const e of exams) {
    if (!e.day) continue;
    const examAt = londonInstant(e.day, e.session === "AM" ? 9 * 60 : 13 * 60 + 30);
    const before = logged.filter((l) => l.subject === e.subject && l.component === e.component && l.at < examAt).map((l) => l.at);
    mostBefore = Math.max(mostBefore, before.length);
    const fifth = nth(before, 5);
    if (fifth !== null && (prepared === null || fifth < prepared)) prepared = fifth;
  }
  add({ id: "prepared", name: "Prepared", group: "academy", description: "Fully log 5 sittings of one exam paper before its exam date", earnedAt: prepared, progress: count(mostBefore, 5) });

  /* ---------- planning ---------- */
  const kept = facts.baseLedger.filter((g) => g.source === "plan");
  const keptAt = new Map(kept.map((g) => [g.ref, g.at]));
  add({ id: "architect", name: "Architect", group: "planning", description: "Keep 10 planned Chronos blocks (focus fills 80% of the block)", earnedAt: nth(kept.map((g) => g.at), 10), progress: count(kept.length, 10) });
  const live = facts.blocks.filter((b) => !b.deleted && b.end > b.start);
  const perfect = (key: (b: (typeof live)[number]) => string, min: number) => {
    const groups = new Map<string, typeof live>();
    for (const b of live) groups.set(key(b), [...(groups.get(key(b)) ?? []), b]);
    let first: number | null = null;
    for (const list of groups.values()) {
      if (list.length < min || !list.every((b) => keptAt.has(b.id))) continue;
      const at = Math.max(...list.map((b) => keptAt.get(b.id)!));
      if (first === null || at < first) first = at;
    }
    return first;
  };
  add({ id: "perfect-day", name: "Perfect Day", group: "planning", description: "Keep every planned block in a day (at least 2)", earnedAt: perfect((b) => dayKey(b.start), 2) });
  add({ id: "perfect-week", name: "Perfect Week", group: "planning", description: "Keep every planned block in a week (at least 5)", earnedAt: perfect((b) => weekOf(b.start), 5) });

  /* ---------- progression ---------- */
  const xp = ledger.reduce((s, g) => s + g.xp, 0);
  for (const level of [5, 10, 20]) {
    const need = xpForLevel(level);
    add({ id: `level-${level}`, name: `Level ${level}`, group: "progression", description: `Reach level ${level}`, earnedAt: xpReachedAt(ledger, need), progress: count(xp, need) });
  }
  const finished = quests.filter((q) => q.state === "complete").map((q) => q.completedAt!).sort((a, b) => a - b);
  add({ id: "first-quest", name: "First Quest", group: "progression", description: "Finish a weekly quest", earnedAt: nth(finished, 1) });
  add({ id: "quest-master", name: "Quest Master", group: "progression", description: "Finish 25 weekly quests", earnedAt: nth(finished, 25), progress: count(finished.length, 25) });
  add({ id: "clean-sweep", name: "Clean Sweep", group: "progression", description: "Finish all three quests in a week", earnedAt: sweeps(quests)[0]?.at ?? null });
  const titleTimes = titles.filter((t) => t.earnedAt !== null && t.group !== "level").map((t) => t.earnedAt!);
  add({ id: "collector", name: "Collector", group: "progression", description: "Earn 10 titles besides your level titles", earnedAt: nth(titleTimes, 10), progress: count(titleTimes.length, 10) });

  /* ---------- chess and piano ---------- */
  const of = (activity: string) => done.filter((s) => s.activityId === activity);
  const practiceHours = (activity: string) => minutes(facts.pieces.filter((p) => p.activityId === activity));
  for (const [activity, first, firstName, tenName] of [
    [CHESS_ACTIVITY, "opening-move", "Opening Move", "Chess: 10 Hours"],
    [PIANO_ACTIVITY, "first-keys", "First Keys", "Piano: 10 Hours"],
  ] as const) {
    const label = activity === CHESS_ACTIVITY ? "chess" : "piano";
    add({ id: first, name: firstName, group: "practice", description: `Finish your first ${label} session (5 minutes or more)`, ...firstAt(of(activity).filter((s) => s.creditedMs >= 5 * MIN)) });
    const mins = practiceHours(activity);
    add({ id: `${label}-10h`, name: tenName, group: "practice", description: `Practise ${label} for 10 hours on the timer`, earnedAt: reachedAt(mins, 600), progress: count(Math.floor(total(mins) / 60), 10) });
  }

  /* ---------- Athlete (counts once Athlete logs workouts and stretches) ---------- */
  const workouts = athleteAmounts(facts.athlete, "workout");
  const mornings = athleteAmounts(facts.athlete, "morning");
  const nights = athleteAmounts(facts.athlete, "night");
  const firstEvent = facts.athlete?.find((e) => e.kind === "workout");
  add({ id: "first-workout", name: "First Workout", group: "athlete", description: "Log your first workout in Athlete", earnedAt: firstEvent?.at ?? null, ...(firstEvent ? { ref: firstEvent.id } : {}) });
  add({ id: "iron-habit", name: "Iron Habit", group: "athlete", description: "Log 25 workouts", earnedAt: reachedAt(workouts, 25), progress: count(workouts.length, 25) });
  add({ id: "centurion", name: "Centurion", group: "athlete", description: "Log 100 workouts", earnedAt: reachedAt(workouts, 100), progress: count(workouts.length, 100) });
  add({ id: "limber", name: "Limber", group: "athlete", description: "Do your morning stretch on 30 days", earnedAt: reachedAt(mornings, 30), progress: count(mornings.length, 30) });
  add({ id: "night-ritual", name: "Night Ritual", group: "athlete", description: "Do your night stretch on 30 days", earnedAt: reachedAt(nights, 30), progress: count(nights.length, 30) });
  // Full Day: morning stretch, a workout and night stretch on the same day.
  const byDay = (list: { at: number }[]) => new Map(list.map((e) => [dayKey(e.at), e.at] as const));
  const m = byDay(mornings), n = byDay(nights);
  const w = new Map<string, number>();
  for (const e of workouts) if (!w.has(dayKey(e.at))) w.set(dayKey(e.at), e.at);
  const full = [...m.keys()].filter((d) => w.has(d) && n.has(d)).map((d) => Math.max(m.get(d)!, w.get(d)!, n.get(d)!));
  // Football and tests (D-058).
  const matches = athleteAmounts(facts.athlete, "match");
  const testDays = athleteAmounts(facts.athlete, "test");
  add({ id: "first-whistle", name: "First Whistle", group: "athlete", description: "Log your first football match", earnedAt: reachedAt(matches, 1), progress: count(matches.length, 1) });
  add({ id: "ever-present", name: "Ever Present", group: "athlete", description: "Play 30 football matches", earnedAt: reachedAt(matches, 30), progress: count(matches.length, 30) });
  add({ id: "benchmark", name: "Benchmark", group: "athlete", description: "Log your first test result", earnedAt: reachedAt(testDays, 1), progress: count(testDays.length, 1) });
  add({ id: "lab-rat", name: "Lab Rat", group: "athlete", description: "Log test results on 25 days", earnedAt: reachedAt(testDays, 25), progress: count(testDays.length, 25) });
  add({ id: "full-day", name: "Full Day", group: "athlete", description: "Morning stretch, a workout and night stretch on the same day", earnedAt: nth(full, 1) });

  return out;
}

/** Subject name helper for the UI. */
export const subjectName = (id: string) => subject(id)?.name ?? id;
