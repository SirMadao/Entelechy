/**
 * The figures behind Observatory's graphs (D-081): every finished or running
 * session cut into coloured pieces, then added up by day, week, month or year.
 * They draw from the first session on and make no claims, so none of
 * Observatory's minimums apply here.
 *
 * A day runs from 04:00 to 04:00 London time, as in Sanctuary, so a late
 * session stays on the evening it belongs to.
 */
import { activity, addDays, londonInstant, minuteOfDay, mondayOf, type Activity, type BlockView } from "./chronos";
import { dayKey } from "./day";
import type { Night } from "./health";
import { subjectSpans, type TimedSession } from "./observatory";
import { creditedSpans, type Span } from "./timer";

/** Minutes after midnight when a day starts. */
export const DAY_START = 240;
const DAY_MS = 24 * 3_600_000;

export type GraphGroup = "subject" | "kind";
export interface GraphInput {
  now: number;
  /** Discarded sessions left out; a running one as `liveSession` makes it. */
  sessions: readonly TimedSession[];
  activities: readonly Activity[];
  blocks: readonly BlockView[];
  /** Nights from the iPhone (D-084). */
  nights?: readonly Night[];
}

/** A stretch of credited time on one day, for one subject. */
export interface Piece extends Span {
  sessionId: string;
  day: string;
  /** The subject, or the activity's name when it isn't study. */
  subject: string;
  kind: string;
  /** False for gym, reading and the like: timed, but not focus. */
  focus: boolean;
}

export const NO_SUBJECT = "No subject";
const KINDS = { revision: "Revision", paper: "Past papers", practice: "Practice", other: "Other timed" } as const;
/** The built-in Revision and Past paper activities say nothing about the subject; Dan's own study activities do. */
const PLAIN = new Set(["00000000-0000-7000-8000-000000000001", "00000000-0000-7000-8000-000000000002"]);

/** The day an instant belongs to, 04:00 to 04:00. */
export const graphDay = (at: number) => (minuteOfDay(at) < DAY_START ? addDays(dayKey(at), -1) : dayKey(at));
export const dayStart = (day: string) => londonInstant(day, DAY_START);

export function focusPieces(input: GraphInput): Piece[] {
  // Blocks by day, so a year of sessions doesn't search every block each time.
  const blocks = new Map<number, BlockView[]>();
  for (const b of input.blocks) {
    if (b.deleted || b.subject === null) continue;
    for (let d = Math.floor(b.start / DAY_MS); d <= Math.floor(b.end / DAY_MS); d++) blocks.set(d, [...(blocks.get(d) ?? []), b]);
  }
  const near = (s: Span) => {
    const out = new Set<BlockView>();
    for (let d = Math.floor(s.from / DAY_MS); d <= Math.floor(s.to / DAY_MS); d++) for (const b of blocks.get(d) ?? []) out.add(b);
    return [...out];
  };
  const credited = creditedSpans(input.sessions);
  const out: Piece[] = [];
  for (const s of input.sessions) {
    const a = s.activityId ? activity(s.activityId, input.activities) : undefined;
    const kind = s.activityId ? a?.kind ?? "other" : "revision";
    const study = kind === "revision" || kind === "paper";
    const name = a && !PLAIN.has(a.id) ? a.name : study ? NO_SUBJECT : "Other";
    for (const span of credited.get(s.id) ?? []) {
      const parts = !study ? [{ ...span, subject: null }] : s.subject ? [{ ...span, subject: s.subject }] : subjectSpans(span, near(span));
      for (const p of parts) {
        for (let from = p.from; from < p.to;) {
          const day = graphDay(from);
          const to = Math.min(p.to, dayStart(addDays(day, 1)));
          out.push({ sessionId: s.id, from, to, day, subject: p.subject ?? name, kind: KINDS[kind], focus: kind !== "other" });
          from = to;
        }
      }
    }
  }
  return out.sort((a, b) => a.from - b.from);
}

export const nameOf = (p: Piece, by: GraphGroup) => (by === "subject" ? p.subject : p.kind);
export const totalMs = (pieces: readonly Piece[]) => pieces.reduce((n, p) => n + p.to - p.from, 0);
export const between = (pieces: readonly Piece[], first: string, last: string) => pieces.filter((p) => p.day >= first && p.day <= last);

export interface Share { name: string; ms: number }
/** Time for each subject or kind, most first. */
export function shares(pieces: readonly Piece[], by: GraphGroup): Share[] {
  const sums = new Map<string, number>();
  for (const p of pieces) sums.set(nameOf(p, by), (sums.get(nameOf(p, by)) ?? 0) + p.to - p.from);
  return [...sums].map(([name, ms]) => ({ name, ms })).sort((a, b) => b.ms - a.ms || (a.name < b.name ? -1 : 1));
}

export function byDay(pieces: readonly Piece[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of pieces) out.set(p.day, (out.get(p.day) ?? 0) + p.to - p.from);
  return out;
}

const FIXED: Record<string, string> = {
  "AQA Maths": "#51deff", "Edexcel Further Maths": "#af9bff", "OCR Computer Science": "#ff8a7a", [NO_SUBJECT]: "#5b7f99",
  Revision: "#51deff", "Past papers": "#af9bff", Practice: "#ffc15a", "Other timed": "#ceffff",
};
const SPARE = ["#ffc15a", "#5ee0a8", "#e6b8ff", "#7aa8ff", "#9be37a", "#ff9aa8"];
/** One colour per name, the same in every graph: subjects are fixed, activities keep their own unless it is taken. */
export function graphColours(pieces: readonly Piece[], activities: readonly Activity[]): Map<string, string> {
  const out = new Map(Object.entries(FIXED));
  const used = new Set(["#51deff", "#af9bff", "#ff8a7a", "#5b7f99", "#ceffff"]);
  for (const name of [...new Set(pieces.filter((p) => p.focus).map((p) => p.subject))].filter((n) => !out.has(n)).sort()) {
    const own = activities.find((a) => a.name === name)?.colour.toLowerCase();
    const colour = own && !used.has(own) ? own : SPARE.find((c) => !used.has(c)) ?? own ?? SPARE[0]!;
    used.add(colour);
    out.set(name, colour);
  }
  return out;
}

/** "2026-12" and `n` months away. */
export function addMonths(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}
export const lastDay = (month: string) => addDays(`${addMonths(month, 1)}-01`, -1);

export interface TimelineRow { day: string; ms: number; bars: (Piece & { left: number; width: number })[] }
/** Each day of a month up to today, latest first, with bars as shares of its 04:00 to 04:00. */
export function timeline(pieces: readonly Piece[], month: string, today: string): TimelineRow[] {
  const end = lastDay(month);
  const rows: TimelineRow[] = [];
  for (let day = end < today ? end : today; day >= `${month}-01`; day = addDays(day, -1)) {
    const from = dayStart(day);
    const length = dayStart(addDays(day, 1)) - from;
    const mine = pieces.filter((p) => p.day === day);
    rows.push({ day, ms: totalMs(mine), bars: mine.map((p) => ({ ...p, left: (p.from - from) / length, width: (p.to - p.from) / length })) });
  }
  return rows;
}

export interface MonthLine { name: string; ms: number[] }
/** Time each month for every name, over the last `count` months. */
export function monthly(pieces: readonly Piece[], by: GraphGroup, today: string, count: number): { months: string[]; lines: MonthLine[] } {
  const months = Array.from({ length: count }, (_, i) => addMonths(today.slice(0, 7), i + 1 - count));
  const inRange = between(pieces, `${months[0]}-01`, today);
  const lines = shares(inRange, by).map(({ name }) => ({
    name, ms: months.map((m) => totalMs(inRange.filter((p) => p.day.startsWith(m) && nameOf(p, by) === name))),
  }));
  return { months, lines };
}

/** The weeks of a year, Monday first, with null outside it. */
export function yearWeeks(year: number): (string | null)[][] {
  const weeks: (string | null)[][] = [];
  for (let monday = mondayOf(`${year}-01-01`); monday <= `${year}-12-31`; monday = addDays(monday, 7)) {
    weeks.push([0, 1, 2, 3, 4, 5, 6].map((i) => { const d = addDays(monday, i); return d.startsWith(String(year)) ? d : null; }));
  }
  return weeks;
}

export interface WeekHours { shares: Share[]; tracked: number; /** From the iPhone, less anything timed meanwhile. */ sleep: number; /** Nights where the iPhone only knows Dan was in bed. */ bed: number; untracked: number; left: number; total: number }
/** Where every hour of a week went: timed, asleep, passed without a timer, or still to come. */
export function weekHours(pieces: readonly Piece[], monday: string, by: GraphGroup, now: number, nights: readonly Night[] = []): WeekHours {
  const from = dayStart(monday);
  const total = dayStart(addDays(monday, 7)) - from;
  const mine = between(pieces, monday, addDays(monday, 6));
  const focus = shares(mine.filter((p) => p.focus), by);
  const other = totalMs(mine.filter((p) => !p.focus));
  const tracked = totalMs(mine);
  const asleep = (bedOnly: boolean) => {
    let ms = 0;
    for (const s of nights.filter((n) => n.bedOnly === bedOnly).flatMap((n) => n.spans)) {
      const [a, b] = [Math.max(s.from, from), Math.min(s.to, from + total, now)];
      if (b > a) ms += b - a - mine.reduce((n, p) => n + Math.max(0, Math.min(b, p.to) - Math.max(a, p.from)), 0);
    }
    return ms;
  };
  const [sleep, bed] = [asleep(false), asleep(true)];
  const known = tracked + sleep + bed;
  const passed = Math.max(known, Math.min(total, Math.max(0, now - from)));
  return { shares: other > 0 ? [...focus, { name: "Other timed", ms: other }] : focus, tracked, sleep, bed, untracked: passed - known, left: total - passed, total };
}
