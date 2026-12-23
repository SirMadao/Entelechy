/**
 * The weekly routine (D-068): a template of Dan's ideal week, one list of slots
 * per weekday. It is a guide, not a plan: slots that name an activity can be
 * copied onto real days as Chronos blocks, and the rest (meals, travel,
 * lessons, sleep) only show the shape of the day.
 *
 * Times are minutes after London midnight. Dan's own week is his data, so it
 * lives in records and loads from a file; it is never written in this code.
 */
import { addDays, BLOCK_SUBJECTS, londonInstant, MAX_ACTIVITY_NAME, mondayOf, parseClock, sameActivityName as sameName, showClock, subjectTwins, type Activity, type ActivityBody, type BlockBody } from "./chronos";
import { isId } from "./ids";
import type { EntRecord } from "./records";
import { trackProblem, type TrackBody } from "./tracks";

export const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;
export const MAX_SLOTS = 60;
export const MAX_SLOT_TITLE = 60;
export const MAX_SLOT_NOTE = 200;

export interface Slot {
  start: number;
  /** Up to 1440: a slot never crosses midnight. */
  end: number;
  title: string;
  /** The activity it becomes when added to a real day, or null for a slot that is only a guide. */
  activityId: string | null;
  /** A subject label, for revision and papers. */
  subject: string | null;
  note?: string;
}
export interface TemplateDayBody {
  /** 0 is Monday. */
  dow: number;
  slots: Slot[];
}

/** 0 for Monday to 6 for Sunday. */
export const dowOf = (day: string) => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
/** Slot times as shown: midnight at the end of the day is 24:00, not 00:00. */
export const slotClock = (minutes: number) => (minutes === 1440 ? "24:00" : showClock(minutes));
const parseSlotClock = (text: unknown) => (typeof text !== "string" ? null : text.trim() === "24:00" ? 1440 : parseClock(text));

const isTrimmed = (v: unknown, max: number) => typeof v === "string" && v.length <= max && v === v.trim();
const isMinute = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 1440;

/** What is wrong with a day's slots, in plain words, or null. Slots must be in order and must not overlap. */
export function slotsProblem(slots: readonly Slot[]): string | null {
  if (slots.length > MAX_SLOTS) return `A day holds at most ${MAX_SLOTS} slots.`;
  let last: Slot | null = null;
  for (const s of slots) {
    if (!isTrimmed(s.title, MAX_SLOT_TITLE) || !s.title) return `Give each slot a name of up to ${MAX_SLOT_TITLE} letters.`;
    if (!isMinute(s.start) || !isMinute(s.end) || s.end <= s.start) return `${s.title} must end after it starts.`;
    if (s.subject !== null && !(BLOCK_SUBJECTS as readonly unknown[]).includes(s.subject)) return `${s.title} has an unknown subject.`;
    if (s.note !== undefined && (!isTrimmed(s.note, MAX_SLOT_NOTE) || !s.note)) return `The note on ${s.title} is too long.`;
    if (last && s.start < last.end) return `${s.title} (${slotClock(s.start)}) overlaps ${last.title}, which ends at ${slotClock(last.end)}.`;
    last = s;
  }
  return null;
}

/** The template: seven lists of slots, Monday first. The latest save of each day wins. */
export function foldTemplate(records: readonly EntRecord[]): Slot[][] {
  const latest = new Map<number, EntRecord<"template.day">>();
  for (const r of records) {
    if (r.kind !== "template.day") continue;
    const rec = r as EntRecord<"template.day">;
    const prev = latest.get(rec.body.dow);
    if (!prev || rec.createdAt > prev.createdAt || (rec.createdAt === prev.createdAt && rec.id > prev.id)) latest.set(rec.body.dow, rec);
  }
  const twins = subjectTwins(records);
  return DAY_NAMES.map((_, dow) => (latest.get(dow)?.body.slots ?? []).map((s) => {
    const twin = s.activityId && twins.get(s.activityId);
    return twin ? { ...s, activityId: twin.id, subject: twin.subject } : s;
  }));
}

/** Minutes of revision and past papers in some slots. */
export function studyMinutes(slots: readonly Slot[], activities: readonly Activity[]): number {
  const study = new Set(activities.filter((a) => a.kind === "revision" || a.kind === "paper").map((a) => a.id));
  return slots.reduce((sum, s) => sum + (s.activityId && study.has(s.activityId) ? s.end - s.start : 0), 0);
}

/* ---------- onto real days ---------- */

export interface Planned {
  blocks: BlockBody[];
  /** Slots left out because something is already there. */
  clashes: number;
}

/**
 * The blocks a template day makes on a real day. Slots that have started are
 * left out, and so is any slot that overlaps something in `busy`, so pressing
 * the button twice adds nothing twice.
 */
export function planDay(slots: readonly Slot[], day: string, busy: readonly { start: number; end: number }[], now: number): Planned {
  const blocks: BlockBody[] = [];
  let clashes = 0;
  for (const s of slots) {
    if (!s.activityId) continue;
    const start = londonInstant(day, s.start);
    const end = londonInstant(day, s.end);
    if (start < now || end <= start) continue;
    if (busy.some((b) => b.start < end && b.end > start)) { clashes++; continue; }
    blocks.push({ activityId: s.activityId, subject: s.subject, start, end });
  }
  return { blocks, clashes };
}

/** From `day` to the Sunday of its week, leaving out days already gone. */
export function restOfWeek(day: string, today: string): string[] {
  const monday = mondayOf(day);
  return DAY_NAMES.map((_, i) => addDays(monday, i)).filter((d) => d >= today && d >= day);
}

/* ---------- routine files ---------- */

export const WEEK_FILE = "entelechy-week";

interface FileSlot extends Omit<Slot, "activityId"> {
  /** An activity's name, matched to the ones on this device. */
  activity: string | null;
}
export interface WeekFile {
  /** Activities to make if no activity has that name. */
  activities: ActivityBody[];
  days: { dow: number; slots: FileSlot[] }[];
  /** A skill plan (D-072), if the file has one. IDs come with it, so loading it again keeps what is passed. */
  tracks: { id: string; body: TrackBody }[];
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const KINDS = ["revision", "paper", "practice", "other"];

/** Reads a routine file. Throws, in plain words, on the first thing wrong: a file loads whole or not at all. */
export function parseWeekFile(text: string, fileName = "That"): WeekFile {
  // Names the file, because the wrong one is easily picked from a folder of downloads.
  const notRoutine = `${fileName} is not a routine file. Choose the .json file made for your week.`;
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error(notRoutine); }
  if (!isObject(raw) || raw.format !== WEEK_FILE || raw.version !== 1 || !Array.isArray(raw.days) || !Array.isArray(raw.activities)) throw new Error(notRoutine);
  const activities = raw.activities.map((a: unknown): ActivityBody => {
    if (!isObject(a) || !isTrimmed(a.name, MAX_ACTIVITY_NAME) || !a.name || typeof a.colour !== "string" || !/^#[0-9a-f]{6}$/.test(a.colour)
      || !KINDS.includes(a.kind as string) || !Number.isInteger(a.defaultMin) || (a.defaultMin as number) < 1 || (a.defaultMin as number) > 1440) throw new Error("The routine file has a bad activity.");
    return { name: a.name as string, colour: a.colour, kind: a.kind as ActivityBody["kind"], defaultMin: a.defaultMin as number };
  });
  const seen = new Set<number>();
  const days = raw.days.map((d: unknown) => {
    if (!isObject(d) || !Number.isInteger(d.dow) || (d.dow as number) < 0 || (d.dow as number) > 6 || seen.has(d.dow as number) || !Array.isArray(d.slots)) throw new Error("The routine file has a bad day.");
    const dow = d.dow as number;
    seen.add(dow);
    const slots = d.slots.map((s: unknown): FileSlot => {
      const start = isObject(s) ? parseSlotClock(s.start) : null;
      const end = isObject(s) ? parseSlotClock(s.end) : null;
      if (!isObject(s) || start === null || end === null || typeof s.title !== "string") throw new Error(`${DAY_NAMES[dow]} has a slot with a bad time or name.`);
      if (s.activity !== undefined && typeof s.activity !== "string") throw new Error(`${s.title} has a bad activity.`);
      return {
        start, end, title: s.title, activity: (s.activity as string | undefined) ?? null,
        subject: (s.subject as string | undefined) ?? null, ...(s.note !== undefined ? { note: s.note as string } : {}),
      };
    });
    const problem = slotsProblem(slots.map(({ activity: _, ...s }) => ({ ...s, activityId: null })));
    if (problem) throw new Error(`${DAY_NAMES[dow]}: ${problem}`);
    return { dow, slots };
  });
  if (raw.tracks !== undefined && !Array.isArray(raw.tracks)) throw new Error("The routine file has a bad skill plan.");
  const tracks = ((raw.tracks ?? []) as unknown[]).map((t) => {
    if (!isObject(t) || !isId(t.id)) throw new Error("The routine file has a bad skill plan.");
    const { id, ...body } = t;
    const wrong = trackProblem(body);
    if (wrong) throw new Error(`The skill plan has a mistake in ${typeof t.name === "string" ? t.name : "a track"}: ${wrong}.`);
    return { id: id as string, body: body as unknown as TrackBody };
  });
  return { activities, days, tracks };
}

/** The activities a file needs that this device does not have. */
export const missingActivities = (file: WeekFile, have: readonly Activity[]) =>
  file.activities.filter((a) => !have.some((h) => sameName(h.name, a.name)));

/** Turns a file's activity names into IDs. `active` first, so a deleted activity is used only if nothing else fits. */
export function resolveWeek(file: WeekFile, active: readonly Activity[], all: readonly Activity[]): TemplateDayBody[] {
  const named = (name: string) => active.find((a) => sameName(a.name, name)) ?? all.find((a) => sameName(a.name, name));
  return file.days.map((d) => ({
    dow: d.dow,
    slots: d.slots.map(({ activity: name, ...s }) => {
      const a = name === null ? null : named(name);
      if (a === undefined) throw new Error(`No activity is called ${name}.`);
      return { ...s, activityId: a?.id ?? null, ...(a?.subject ? { subject: a.subject } : {}) };
    }),
  }));
}
