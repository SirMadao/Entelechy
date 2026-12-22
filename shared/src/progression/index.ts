/**
 * Progression beyond levels (D-054): titles, weekly quests and achievements.
 * One call works everything out from records; the UI only displays it.
 */
import type { AttemptView, PaperView } from "../academy/papers";
import type { ExamDate } from "../academy/revision";
import type { Todo } from "../todos";
import { levelFor, type Level, type XpBlock, type XpGain } from "../xp";
import { achievementStatuses, type AchievementStatus } from "./achievements";
import { buildFacts, type AthleteEvent, type ProgSession } from "./facts";
import { questGains, questStatuses, suggestQuests, type QuestOffer, type QuestStatus, type QuestView } from "./quests";
import { titleStatuses, wornTitle, type TitleStatus } from "./titles";

export * from "./achievements";
export * from "./facts";
export * from "./quest-kinds";
export * from "./quests";
export * from "./titles";

export interface ProgressionInput {
  /** Finished sessions, plus a running one as `liveSession` makes it. Discarded sessions left out. */
  sessions: readonly ProgSession[];
  papers: readonly PaperView[];
  attempts: readonly AttemptView[];
  blocks: readonly XpBlock[];
  quests: readonly QuestView[];
  exams: readonly ExamDate[];
  /** Athlete's workouts and stretches (`athleteEvents`); null leaves Athlete out, so its quests are not offered. */
  athlete?: readonly AthleteEvent[] | null;
  /** Chronos to-dos (`foldTodos`), which earn a little XP when ticked (D-064). */
  todos?: readonly Todo[];
  /** The title Dan chose (`foldWorn`), or null. */
  worn: string | null;
  now: number;
}

export interface Progression {
  /** Every XP gain, quests included, oldest first. */
  ledger: XpGain[];
  total: number;
  level: Level;
  quests: QuestStatus[];
  /** Quests Dan could accept this week. */
  offers: QuestOffer[];
  titles: TitleStatus[];
  worn: TitleStatus;
  achievements: AchievementStatus[];
}

export function progression(input: ProgressionInput): Progression {
  const facts = buildFacts(input);
  const quests = questStatuses(facts, input.quests);
  const ledger = [...facts.baseLedger, ...questGains(quests)].sort((a, b) => a.at - b.at || (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));
  const total = ledger.reduce((s, g) => s + g.xp, 0);
  const titles = titleStatuses(facts, ledger);
  return {
    ledger,
    total,
    level: levelFor(total),
    quests,
    offers: suggestQuests(facts, input.quests),
    titles,
    worn: wornTitle(titles, input.worn),
    achievements: achievementStatuses(facts, ledger, quests, titles, input.exams),
  };
}

/** How old an unlock may be and still be celebrated. */
export const FRESH_UNLOCK_MS = 2 * 60_000;

/**
 * What to celebrate when progression changes from `previous` to `next`: newly
 * earned achievements and a level up, but only if earned in the last two
 * minutes. Records that arrive by sync (earned on another device, maybe hours
 * ago) or by import also change progression, and must not replay as new.
 */
export function freshUnlocks(previous: Progression, next: Progression, now: number): { achievements: AchievementStatus[]; levelUpAt: number | null } {
  const since = now - FRESH_UNLOCK_MS;
  const had = new Set(previous.achievements.filter((a) => a.earnedAt !== null).map((a) => a.id));
  const achievements = next.achievements.filter((a) => a.earnedAt !== null && a.earnedAt >= since && !had.has(a.id));
  const lastAt = next.ledger[next.ledger.length - 1]?.at ?? null;
  const levelUpAt = next.level.level > previous.level.level && lastAt !== null && lastAt >= since ? lastAt : null;
  return { achievements, levelUpAt };
}
