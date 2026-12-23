/** Nexus's unasked briefings on this device (D-066): which is due, which were given, and whether they are read aloud. */
import { dayKey } from "../../../shared/src/day";
import { briefingDue, BRIEFING_KINDS, dayFacts, parseQuestion, type Briefing } from "../../../shared/src/nexus";
import { byKind, type EntelechyDb } from "../db/db";
import { getMeta, setMeta } from "../db/write";
import { calendarNow } from "./calendar";

export type BriefingMode = "speak" | "show" | "off";
const MODE = "nexus.briefings";
const GIVEN = "nexus.briefingsGiven";

/**
 * Dan's choice for this device. Until he makes one, briefings are read aloud
 * only where "Hey Nexus" is on, and shown silently elsewhere, so a phone in a
 * lesson never starts talking.
 */
export async function briefingMode(db: EntelechyDb): Promise<BriefingMode> {
  return (await getMeta<BriefingMode>(db, MODE)) ?? ((await getMeta<boolean>(db, "nexus.wake")) ? "speak" : "show");
}
export const setBriefingMode = (db: EntelechyDb, mode: BriefingMode) => setMeta(db, MODE, mode);

const givenToday = async (db: EntelechyDb, today: string) => ((await getMeta<string[]>(db, GIVEN)) ?? []).filter((id) => id.startsWith(today));

/** The briefing to give now, or null. Call `markBriefing` once it is on screen. */
export async function loadBriefing(db: EntelechyDb): Promise<Briefing | null> {
  const calendar = await calendarNow();
  const now = Date.now();
  return briefingDue(dayFacts(await byKind(db, BRIEFING_KINDS), calendar, now), await givenToday(db, dayKey(now)));
}

export async function markBriefing(db: EntelechyDb, id: string): Promise<void> {
  const given = await givenToday(db, id.slice(0, 10));
  if (!given.includes(id)) await setMeta(db, GIVEN, [...given, id]);
}

/** When Dan asks for the briefing himself, the unasked one is not repeated. */
export async function noteAsked(db: EntelechyDb, said: string): Promise<void> {
  const now = Date.now();
  if (parseQuestion(said, now)?.ask === "briefing") await markBriefing(db, `${dayKey(now)}:day`);
}
