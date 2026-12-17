/**
 * Titles, quests and achievements storage (D-054). Only Dan's choices are
 * stored (quests accepted or dropped, the title he wears); everything earned
 * is worked out in shared/src/progression from the other records.
 */
import { newId } from "../../../shared/src/ids";
import { foldQuests, foldWorn, type QuestBody, type QuestOffer, type QuestView } from "../../../shared/src/progression";
import type { EntelechyDb } from "./db";
import { write } from "./write";

export interface ProgressionChoices {
  quests: QuestView[];
  /** The title Dan chose to wear, or null for his level title. */
  worn: string | null;
}

export async function loadProgressionChoices(db: EntelechyDb): Promise<ProgressionChoices> {
  const records = await db.records.where("kind").anyOf("quest.accept", "quest.drop", "title.wear").toArray();
  return { quests: foldQuests(records), worn: foldWorn(records) };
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
