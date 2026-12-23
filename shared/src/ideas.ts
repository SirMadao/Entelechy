/**
 * Block ideas: suggestions Observatory hands to Chronos in the address, such
 * as "#/chronos?ideas=...". Chronos only offers them as drafts, so nothing is
 * planned until Dan saves it, and a bad link offers nothing.
 */
import { BLOCK_SUBJECTS } from "./chronos";
import { isId } from "./ids";

export interface Idea {
  /** London day, and minutes after its midnight. */
  day: string;
  start: number;
  min: number;
  activityId: string;
  subject: string | null;
  /** What to do in it, in plain words. */
  text: string;
}

export const MAX_IDEAS = 5;
const MAX_IDEA_TEXT = 160;
const isDay = (v: unknown): v is string => typeof v === "string" && /^20\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`));
const isWhole = (v: unknown, min: number, max: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

const valid = (v: unknown): v is Idea => {
  if (typeof v !== "object" || v === null) return false;
  const i = v as Record<string, unknown>;
  return isDay(i.day) && isWhole(i.start, 0, 1439) && isWhole(i.min, 1, 1440 - (i.start as number)) && isId(i.activityId)
    && (i.subject === null || (BLOCK_SUBJECTS as readonly unknown[]).includes(i.subject))
    && typeof i.text === "string" && i.text.length <= MAX_IDEA_TEXT;
};

export const chronosLink = (ideas: readonly Idea[]) =>
  ideas.length ? `#/chronos?ideas=${encodeURIComponent(JSON.stringify(ideas.map(({ day, start, min, activityId, subject, text }) => ({ day, start, min, activityId, subject, text }))))}` : "#/chronos";

/** The ideas and the day in Chronos's address; anything malformed is left out. */
export function readChronosLink(hash: string): { day: string | null; ideas: Idea[] } {
  const q = new URLSearchParams(hash.split("?").slice(1).join("?"));
  const day = q.get("day");
  let ideas: Idea[] = [];
  try {
    const list: unknown = JSON.parse(q.get("ideas") ?? "[]");
    if (Array.isArray(list)) ideas = list.filter(valid).slice(0, MAX_IDEAS);
  } catch { /* not one of our links */ }
  return { day: isDay(day) ? day : null, ideas };
}
