/**
 * Titles, quests and achievements storage (D-054). Only Dan's choices are
 * stored (quests accepted or dropped, the title he wears); everything earned
 * is worked out in shared/src/progression from the other records.
 */
import { newId } from "../../../shared/src/ids";
import { foldQuests, foldWorn, type QuestBody, type QuestOffer, type QuestView } from "../../../shared/src/progression";
import { progression, type AthleteEvent, type ProgSession, type Progression } from "../../../shared/src/progression";
import type { AttemptView, PaperView } from "../../../shared/src/academy/papers";
import type { ExamDate } from "../../../shared/src/academy/revision";
import type { BlockView } from "../../../shared/src/chronos";
import type { Todo } from "../../../shared/src/todos";
import { folded, type EntelechyDb } from "./db";
import type { SessionView } from "./timer";
import { write } from "./write";

export interface ProgressionChoices {
  quests: QuestView[];
  /** The title Dan chose to wear, or null for his level title. */
  worn: string | null;
}

export const loadProgressionChoices: (db: EntelechyDb) => Promise<ProgressionChoices> =
  folded(["quest.accept", "quest.drop", "title.wear"], (records) => ({ quests: foldQuests(records), worn: foldWorn(records) }));

/** Everything XP, quests and awards are worked out from, as the loaders give it. */
export interface Earned {
  sessions: readonly SessionView[];
  papers: readonly PaperView[];
  attempts: readonly AttemptView[];
  exams: readonly ExamDate[];
  blocks: readonly BlockView[];
  athlete: readonly AthleteEvent[];
  todos: readonly Todo[];
  choices: ProgressionChoices;
}

const PARTS = ["sessions", "papers", "attempts", "exams", "blocks", "athlete", "todos", "choices"] as const;
const minuteOf = (at: number) => Math.floor(at / 60_000);
let last: { from: Earned; at: number; live: string; result: Progression } | undefined;

/**
 * XP, quests, titles and achievements at `now`. Cockpit, Odyssey, Nexus's
 * readouts and its nudges all ask this for the same records as the app opens,
 * so the last answer is kept and shared for the rest of its minute. A session
 * running (`live`, from `liveSession`) must be the same too: ask with the
 * minute, not the second, to share it.
 */
export function progressOf(from: Earned, now: number, live: ProgSession | null = null): Progression {
  const running = live ? JSON.stringify(live) : "";
  if (last && last.live === running && minuteOf(last.at) === minuteOf(now) && PARTS.every((p) => from[p] === last!.from[p])) return last.result;
  const finished = from.sessions.filter((s) => s.state === "finished" && !s.discarded);
  const { papers, attempts, exams, blocks, athlete, todos, choices } = from;
  const result = progression({ sessions: live ? [...finished, live] : finished, papers, attempts, exams, blocks, athlete, todos, ...choices, now });
  last = { from: Object.fromEntries(PARTS.map((p) => [p, from[p]])) as unknown as Earned, at: now, live: running, result };
  return result;
}

/** Accept one of this week's offers. The target is fixed from now on. */
export async function acceptQuest(db: EntelechyDb, offer: QuestOffer | QuestBody, now = Date.now()): Promise<string> {
  const id = newId(now);
  const body: QuestBody = { week: offer.week, kind: offer.kind, target: offer.target, ...(offer.topic ? { topic: { subject: offer.topic.subject, code: offer.topic.code } } : {}) };
  await write(db, "quest.accept", id, body, { now });
  return id;
}

/** Give up a quest: no penalty, and its slot is free for another this week. */
export async function dropQuest(db: EntelechyDb, questId: string, now = Date.now()): Promise<void> {
  await write(db, "quest.drop", questId, {}, { now });
}

/** Wear a title under the level, or null to go back to the level title. */
export async function wearTitle(db: EntelechyDb, titleId: string | null, now = Date.now()): Promise<void> {
  await write(db, "title.wear", newId(now), { titleId }, { now });
}
