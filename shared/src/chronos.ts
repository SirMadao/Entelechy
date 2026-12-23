/**
 * Chronos: planned blocks (D-016, R10). A block is Dan's plan for a slot of
 * time; until the sign-in test ends (D-039), it reaches Google Calendar as a
 * draft link Dan saves himself, then Chronos writes directly (D-038).
 *
 * Times are stored as exact instants; days and clock times are London's.
 */
import { HOME_TIME_ZONE } from "./day";
import type { EntRecord } from "./records";

export type ActivityKind = "revision" | "paper" | "practice" | "other";
export interface Activity {
  id: string;
  name: string;
  /** Design token colour. */
  colour: string;
  kind: ActivityKind;
  defaultMin: number;
}

/**
 * The V1 design's activities, built in for 1.0 with fixed IDs so every device
 * agrees on them. Editable activities (R10's activity records) can come later.
 */
export const ACTIVITIES: readonly Activity[] = [
  { id: "00000000-0000-7000-8000-000000000001", name: "Revision", colour: "#51deff", kind: "revision", defaultMin: 50 },
  { id: "00000000-0000-7000-8000-000000000002", name: "Past paper", colour: "#af9bff", kind: "paper", defaultMin: 90 },
  { id: "00000000-0000-7000-8000-000000000003", name: "Chess", colour: "#ffc15a", kind: "practice", defaultMin: 30 },
  { id: "00000000-0000-7000-8000-000000000004", name: "Piano", colour: "#5ee0a8", kind: "practice", defaultMin: 30 },
  { id: "00000000-0000-7000-8000-000000000005", name: "Gym", colour: "#ff8a7a", kind: "other", defaultMin: 60 },
  // Athlete (D-055): so stretches and home workouts can be planned as blocks.
  { id: "00000000-0000-7000-8000-000000000006", name: "Morning stretch", colour: "#9be37a", kind: "other", defaultMin: 10 },
  { id: "00000000-0000-7000-8000-000000000007", name: "Night stretch", colour: "#7aa8ff", kind: "other", defaultMin: 10 },
  { id: "00000000-0000-7000-8000-000000000008", name: "Workout", colour: "#ff9aa8", kind: "other", defaultMin: 45 },
  // Athena's reading time (D-078).
  { id: "00000000-0000-7000-8000-00000000000a", name: "Reading", colour: "#e6b8ff", kind: "other", defaultMin: 30 },
  // Skills (D-082).
  { id: "00000000-0000-7000-8000-00000000000b", name: "Electronics", colour: "#46d6c2", kind: "practice", defaultMin: 40 },
  { id: "00000000-0000-7000-8000-00000000000c", name: "Public speaking", colour: "#ff9f50", kind: "practice", defaultMin: 5 },
  // Skills (D-086). It shares a colour already in the editor, which has no room for a thirteenth.
  { id: "00000000-0000-7000-8000-00000000000d", name: "Philosophy", colour: "#af9bff", kind: "practice", defaultMin: 30 },
];
/**
 * What a block made from a to-do counts as (D-065). It is not in the pickers:
 * such a block shows the to-do's own title instead.
 */
export const TODO_ACTIVITY: Activity = { id: "00000000-0000-7000-8000-000000000009", name: "To-do", colour: "#ceffff", kind: "other", defaultMin: 30 };
const BUILT_IN = new Set(ACTIVITIES.map((a) => a.id));
export const activity = (id: string, list: readonly Activity[] = ACTIVITIES) => list.find((a) => a.id === id);

/** Colours a new activity can take: the design's tokens. */
export const ACTIVITY_COLOURS = ["#51deff", "#af9bff", "#ffc15a", "#5ee0a8", "#ff8a7a", "#ff9aa8", "#9be37a", "#7aa8ff"] as const;
export const ACTIVITY_KINDS: readonly ActivityKind[] = ["revision", "paper", "practice", "other"];
export const MAX_ACTIVITY_NAME = 40;

export type ActivityBody = Omit<Activity, "id">;
export interface ActivityList {
  /** What the pickers offer: built-ins and Dan's own, minus deleted ones. */
  active: Activity[];
  /** Everything ever known, so old blocks keep their names. */
  all: Activity[];
}

/**
 * Built-in activities plus Dan's own (R10's activity records); latest edit
 * wins. A delete hides an activity from the pickers, built-in ones included.
 */
export function foldActivities(records: readonly EntRecord[]): ActivityList {
  const own = new Map<string, { body: ActivityBody; at: number; id: string }>();
  const deleted = new Set<string>();
  for (const r of records) {
    if (r.kind === "activity.delete") deleted.add(r.ref);
    if (r.kind === "activity.create" || r.kind === "activity.edit") {
      const prev = own.get(r.ref);
      if (!prev || r.createdAt > prev.at || (r.createdAt === prev.at && r.id > prev.id)) own.set(r.ref, { body: r.body as ActivityBody, at: r.createdAt, id: r.id });
    }
  }
  const mine = [...own.entries()].sort((a, b) => a[1].at - b[1].at).map(([id, v]) => ({ id, ...v.body }));
  // Preserve built-in IDs and their order while applying the latest saved edits.
  const byId = new Map<string, Activity>(ACTIVITIES.map(a => [a.id, a]));
  for (const edited of mine) byId.set(edited.id, edited);
  const all = Array.from(byId.values());
  // Dan may have made his own "Reading" or "Electronics" before it was built in: his is the one the pickers show.
  const mineByName = mine.filter((a) => !deleted.has(a.id) && !BUILT_IN.has(a.id)).map((a) => a.name.toLowerCase());
  const active = all.filter((a) => !deleted.has(a.id) && !(BUILT_IN.has(a.id) && mineByName.includes(a.name.toLowerCase())));
  return { all: [...all, TODO_ACTIVITY], active };
}

/** Dan's subjects as calendar labels (D-022 order). */
export const BLOCK_SUBJECTS = ["AQA Maths", "Edexcel Further Maths", "OCR Computer Science"] as const;

export const MAX_BLOCK_MS = 24 * 3_600_000;

/* ---------- London days and times ---------- */

const parts = new Map<string, Intl.DateTimeFormat>();
function londonParts(at: number) {
  let f = parts.get(HOME_TIME_ZONE);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone: HOME_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
    parts.set(HOME_TIME_ZONE, f);
  }
  const p = f.formatToParts(at);
  const get = (t: string) => Number(p.find((x) => x.type === t)?.value);
  return { y: get("year"), mo: get("month"), d: get("day"), h: get("hour"), mi: get("minute") };
}

/** London's offset from UTC at an instant, in ms (0 or 3,600,000). */
const offsets = new Map<number, number>();
function offsetAt(at: number): number {
  // UK clocks change on a whole UTC hour, so the offset is the same for the whole hour.
  // Intl formatting is slow, and XP and quests ask for this thousands of times a render.
  const hour = Math.floor(at / 3_600_000);
  let o = offsets.get(hour);
  if (o === undefined) {
    const p = londonParts(hour * 3_600_000);
    o = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi) - hour * 3_600_000;
    if (offsets.size > 50_000) offsets.clear();
    offsets.set(hour, o);
  }
  return o;
}

/** The instant of a London clock time: `minutes` after midnight on `day` ("2027-04-14"). */
export function londonInstant(day: string, minutes: number): number {
  const [y, mo, d] = day.split("-").map(Number) as [number, number, number];
  const naive = Date.UTC(y, mo - 1, d, 0, minutes);
  const first = naive - offsetAt(naive);
  return naive - offsetAt(first); // re-check across a clock change
}

/** Minutes after London midnight. */
export function minuteOfDay(at: number): number {
  const local = Math.floor((at + offsetAt(at)) / 60_000);
  return ((local % 1440) + 1440) % 1440;
}

export function addDays(day: string, n: number): string {
  const [y, mo, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, mo - 1, d + n)).toISOString().slice(0, 10);
}

/** Monday of the week holding `day`. */
export function mondayOf(day: string): string {
  const dow = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(day, -dow);
}

/** "18:05" → 1085; null if not a time. */
export function parseClock(text: string): number | null {
  const m = /^(\d{1,2})(?::?(\d{2}))?$/.exec(text.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2] ?? 0);
  return h < 24 && mi < 60 ? h * 60 + mi : null;
}
export const showClock = (minutes: number) => `${String(Math.floor(minutes / 60) % 24).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/* ---------- Blocks ---------- */

export interface BlockBody {
  activityId: string;
  /** A subject label, for revision and papers. */
  subject: string | null;
  start: number;
  end: number;
  /** The to-do this block was made from, and its title, shown instead of the activity (D-065). Both or neither. */
  title?: string;
  todoId?: string;
}
export interface BlockView extends BlockBody {
  id: string;
  deleted: boolean;
  /** When its current times were set: the device time of its latest create or edit. "Plan kept" needs this before the block (review 006, S7). */
  plannedAt: number;
}

export const blockTitle = (b: Pick<BlockBody, "activityId" | "subject" | "title">, list: readonly Activity[] = ACTIVITIES) =>
  b.title ?? [activity(b.activityId, list)?.name ?? "Plan", b.subject].filter(Boolean).join(" · ");

export function foldBlocks(records: readonly EntRecord[]): BlockView[] {
  const byRef = new Map<string, EntRecord[]>();
  for (const r of records) if (r.kind.startsWith("block.")) byRef.set(r.ref, [...(byRef.get(r.ref) ?? []), r]);
  const out: BlockView[] = [];
  for (const [id, recs] of byRef) {
    const versions = recs
      .filter((r) => r.kind === "block.create" || r.kind === "block.edit")
      .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    if (!versions.some((r) => r.kind === "block.create")) continue;
    const latest = versions[versions.length - 1]!;
    const body = latest.body as BlockBody;
    out.push({ id, ...body, deleted: recs.some((r) => r.kind === "block.delete"), plannedAt: latest.createdAt });
  }
  return out.sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : 1));
}

/** Blocks overlapping a London day, earliest first. */
export function blocksOnDay(blocks: readonly BlockView[], day: string): BlockView[] {
  const from = londonInstant(day, 0);
  const to = londonInstant(addDays(day, 1), 0);
  return blocks.filter((b) => !b.deleted && b.end > from && b.start < to);
}

/* ---------- Google Calendar ---------- */

const gcalTime = (at: number) => new Date(at).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/**
 * A Google Calendar "new event" link with the block filled in. Google saves it
 * only when Dan presses Save. The reference lets direct sync (D-038) match the
 * event to its block later.
 */
export function calendarDraftUrl(block: BlockBody & { id: string }, list: readonly Activity[] = ACTIVITIES): string {
  const q = new URLSearchParams({
    action: "TEMPLATE",
    text: blockTitle(block, list),
    dates: `${gcalTime(block.start)}/${gcalTime(block.end)}`,
    ctz: HOME_TIME_ZONE,
    details: `Planned in Entelechy (ref ${block.id})`,
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

/** Google Calendar's own view of a London day. */
export function calendarDayUrl(day: string): string {
  const [y, mo, d] = day.split("-").map(Number) as [number, number, number];
  return `https://calendar.google.com/calendar/r/day/${y}/${mo}/${d}`;
}
