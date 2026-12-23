/**
 * The figures behind Nexus's weekly review and nudges (D-057), worked out
 * from this device's records the same way Cockpit works out XP.
 */
import { activity, addDays, blocksOnDay, londonInstant, minuteOfDay } from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";
import { subject } from "../../../shared/src/academy/subjects";
import { focusByDay } from "../../../shared/src/timer";
import { CONTEXT_KINDS, nexusContext, nudges, weekFacts, weekStart, type Nudge, type WeekFacts } from "../../../shared/src/nexus";
import { xpBetween } from "../../../shared/src/xp";
import { loadAcademy } from "../db/academy";
import { loadAthlete } from "../db/athlete";
import { loadActivities, loadBlocks } from "../db/chronos";
import { byKind, type EntelechyDb } from "../db/db";
import { loadProgressionChoices, progressOf } from "../db/progression";
import { loadSessions } from "../db/timer";
import { loadTodos } from "../db/todos";
import { getMeta, setMeta } from "../db/write";

async function gather(db: EntelechyDb, now: number) {
  const [{ sessions }, academy, athlete, choices, blocks, todos, activities, records] = await Promise.all([
    loadSessions(db), loadAcademy(db), loadAthlete(db), loadProgressionChoices(db), loadBlocks(db), loadTodos(db), loadActivities(db), byKind(db, CONTEXT_KINDS),
  ]);
  const { papers, attempts, exams: dates } = academy;
  const prog = progressOf({ sessions, papers, attempts, exams: dates, blocks, choices, athlete: athlete.events, todos }, now);
  const exams = dates.map((e) => ({ name: `${subject(e.subject)?.name ?? e.subject} ${e.component}`, day: e.day }));
  return {
    finished: sessions.filter((s) => s.state === "finished" && !s.discarded), blocks: blocks.filter((b) => !b.deleted),
    prog, athlete, exams, ticks: academy.ticks, activities: activities.all, context: nexusContext(records, now),
  };
}

/** The week (Monday to Sunday) containing `day`, today by default. */
export async function loadWeekFacts(db: EntelechyDb, now = Date.now(), day = dayKey(now)): Promise<WeekFacts> {
  const g = await gather(db, now);
  const from = weekStart(day);
  const xp = xpBetween(g.prog.ledger, londonInstant(from, 0), londonInstant(addDays(from, 7), 0));
  const inWeek = g.prog.ledger.filter((x) => dayKey(x.at) >= from && dayKey(x.at) <= addDays(from, 6));
  return weekFacts({
    from,
    focusByDay: focusByDay(g.finished),
    blocks: g.blocks,
    kept: inWeek.filter((x) => x.source === "plan").map((x) => x.ref),
    paperDays: inWeek.filter((x) => x.source === "paper").map((x) => dayKey(x.at)),
    tickDays: g.ticks.map((t) => t.on),
    athlete: g.athlete.events,
    xp,
    neglected: g.context.reviseNext.map((r) => r.title),
    exams: g.exams,
    today: dayKey(now),
  });
}

const SHOWN = "nexus.nudgesShown";

/** Nudges to show now (at most two a day, each once). Call `markNudgeShown` when one is shown. */
export async function loadNudges(db: EntelechyDb, now = Date.now()): Promise<Nudge[]> {
  const g = await gather(db, now);
  const today = dayKey(now);
  const shown = ((await getMeta<string[]>(db, SHOWN)) ?? []).filter((id) => id.startsWith(today));
  const study = blocksOnDay(g.blocks, today).filter((b) => ["revision", "paper"].includes(activity(b.activityId, g.activities)?.kind ?? "")).length;
  const next = g.exams.filter((e): e is { name: string; day: string } => !!e.day && e.day >= today).sort((a, b) => (a.day < b.day ? -1 : 1))[0] ?? null;
  return nudges({
    now, minute: minuteOfDay(now), shown, athlete: g.athlete.events,
    topTopic: g.context.reviseNext[0]?.title ?? null, nextExam: next, studyBlocksToday: study,
    focusMinutesToday: Math.round((focusByDay(g.finished).get(today) ?? 0) / 60_000),
  });
}

export async function markNudgeShown(db: EntelechyDb, id: string): Promise<void> {
  const today = id.slice(0, 10);
  const shown = ((await getMeta<string[]>(db, SHOWN)) ?? []).filter((x) => x.startsWith(today));
  if (!shown.includes(id)) await setMeta(db, SHOWN, [...shown, id]);
}
