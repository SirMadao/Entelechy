/**
 * Sleep, steps and resting heart rate from Dan's iPhone (D-084).
 *
 * A web app cannot read Apple Health, so an iPhone Shortcut sends samples as
 * lines of text and this file turns them into one record a day:
 *
 *   sleep | start | end | stage
 *   steps | start | count
 *   heart | start | beats per minute
 *
 * Shortcuts writes dates in the phone's own style unless told otherwise, so
 * "23 Dec 2026 at 07:12" is read as well as ISO 8601. That saves Dan setting a
 * format on every date.
 */
import { addDays, londonInstant, minuteOfDay } from "./chronos";
import { dayKey } from "./day";
import type { EntRecord } from "./records";
import type { Span } from "./timer";

/** The "device" these records come from: the Worker makes them on the Shortcut's behalf. */
export const HEALTH_DEVICE = "5e6e1e0c-0000-4000-8000-000000000002";

export const SLEEP_STAGES = ["core", "deep", "rem", "asleep", "awake", "bed"] as const;
export type SleepStage = (typeof SLEEP_STAGES)[number];
export interface SleepPart extends Span { stage: SleepStage }

export interface HealthBodies {
  /** One night: `on` is the day Dan woke up. The whole night again, latest wins per day. `ref` is the record's own ID. */
  "health.sleep": { on: string; parts: SleepPart[] };
  /** Steps on one London day, latest wins. */
  "health.steps": { on: string; steps: number };
  /** Resting heart rate on one London day, latest wins. */
  "health.pulse": { on: string; bpm: number };
  /** One sleep Dan logged himself (D-086): `to` is null until he wakes. The whole sleep again, latest wins. `ref` is the sleep's ID. */
  "sleep.log": { from: number; to: number | null };
  /** Remove a logged sleep. `ref` is its ID. */
  "sleep.delete": Record<string, never>;
}
export const HEALTH_KINDS = ["health.sleep", "health.steps", "health.pulse", "sleep.log", "sleep.delete"] as const satisfies readonly (keyof HealthBodies)[];

export const MAX_PARTS = 400;
const MAX_PART_MS = 24 * 3_600_000;
const MAX_STEPS_A_DAY = 200_000;
const MIN_BPM = 20;
const MAX_BPM = 250;
const isInt = (v: unknown, min: number, max: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

/** What is wrong with a health record's body, or null. `isTime` and `isDay` are records.ts's own checks. */
export function healthProblem(kind: keyof HealthBodies, body: Record<string, unknown>, isTime: (v: unknown) => boolean, isDay: (v: unknown) => boolean): string | null {
  if (kind === "sleep.delete") return Object.keys(body).length ? "unexpected field" : null;
  if (kind === "sleep.log") {
    const { from, to } = body;
    if (Object.keys(body).length !== 2 || !isTime(from)) return "bad sleep";
    if (to === null) return null;
    return isTime(to) && (to as number) > (from as number) && (to as number) - (from as number) <= MAX_PART_MS ? null : "bad sleep time";
  }
  const field = { "health.sleep": "parts", "health.steps": "steps", "health.pulse": "bpm" }[kind];
  if (Object.keys(body).some((k) => k !== "on" && k !== field)) return "unexpected field";
  if (!isDay(body.on)) return "bad day";
  if (kind === "health.steps") return isInt(body.steps, 0, MAX_STEPS_A_DAY) ? null : "bad steps";
  if (kind === "health.pulse") return isInt(body.bpm, MIN_BPM, MAX_BPM) ? null : "bad heart rate";
  if (!Array.isArray(body.parts) || body.parts.length < 1 || body.parts.length > MAX_PARTS) return "bad sleep";
  for (const p of body.parts as unknown[]) {
    if (typeof p !== "object" || p === null || Object.keys(p).length !== 3) return "bad sleep part";
    const { from, to, stage } = p as Record<string, unknown>;
    if (!isTime(from) || !isTime(to) || (to as number) <= (from as number) || (to as number) - (from as number) > MAX_PART_MS) return "bad sleep time";
    if (!(SLEEP_STAGES as readonly unknown[]).includes(stage)) return "bad sleep stage";
  }
  return null;
}

/* ---------- reading what the Shortcut sends ---------- */

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const CLOCK = String.raw`(?:,?\s*(?:at\s+)?(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?\s*([ap])?\.?(?:m\.?)?)?$`;
const ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/;
const DAY_FIRST = new RegExp(String.raw`^(?:[a-z]+,?\s+)?(\d{1,2})\s+([a-z]{3,9})\.?,?\s+(\d{4})${CLOCK}`, "i");
const MONTH_FIRST = new RegExp(String.raw`^(?:[a-z]+,\s+)?([a-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})${CLOCK}`, "i");
const SLASHES = new RegExp(String.raw`^(\d{1,2})/(\d{1,2})/(\d{4})${CLOCK}`, "i");

function london(year: number, month: number, day: number, hour: number, minute: number, half?: string): number | null {
  if (half) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (half.toLowerCase() === "p" ? 12 : 0);
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day || hour > 23 || minute > 59) return null;
  return londonInstant(date.toISOString().slice(0, 10), hour * 60 + minute);
}

/** A date as Shortcuts writes it. Without a time zone it is London time; slashes are day first. */
export function readDate(text: string): number | null {
  const s = text.replace(/[\s\u202f\u00a0]+/g, " ").trim();
  let m = ISO.exec(s);
  if (m) {
    const [, y, mo, d, h = "0", mi = "0", zone] = m;
    const local = london(+y!, +mo!, +d!, +h, +mi);
    if (local === null || !zone) return local;
    const offset = zone === "Z" ? 0 : (zone[0] === "-" ? -1 : 1) * (+zone.slice(1, 3) * 60 + +zone.slice(-2));
    return Date.UTC(+y!, +mo! - 1, +d!, +h, +mi) - offset * 60_000;
  }
  const month = (name: string) => MONTHS.indexOf(name.slice(0, 3).toLowerCase()) + 1;
  if ((m = DAY_FIRST.exec(s))) return london(+m[3]!, month(m[2]!), +m[1]!, +(m[4] ?? 0), +(m[5] ?? 0), m[6]);
  if ((m = MONTH_FIRST.exec(s))) return london(+m[3]!, month(m[1]!), +m[2]!, +(m[4] ?? 0), +(m[5] ?? 0), m[6]);
  if ((m = SLASHES.exec(s))) return london(+m[3]!, +m[2]!, +m[1]!, +(m[4] ?? 0), +(m[5] ?? 0), m[6]);
  return null;
}

/** "8,234", "8234 count" or "61.5 bpm". */
function readNumber(text: string): number | null {
  const m = /^(\d{1,3}(?:[, ]\d{3})+|\d+)(\.\d+)?(?:\s*[a-z/]+)?$/i.exec(text.replace(/[\u202f\u00a0]/g, " ").trim());
  return m ? Number(m[1]!.replace(/[, ]/g, "") + (m[2] ?? "")) : null;
}

/** Apple's stage names, or its own numbers for them. */
function readStage(text: string): SleepStage | null {
  const s = text.trim().toLowerCase();
  const numbered = (["bed", "asleep", "awake", "core", "deep", "rem"] as const)[/^\d$/.test(s) ? Number(s) : -1];
  if (numbered) return numbered;
  if (s.includes("bed")) return "bed";
  return (["core", "deep", "rem", "awake", "asleep"] as const).find((x) => s.includes(x)) ?? (s.includes("unspecified") ? "asleep" : null);
}

/** The day a sleep sample belongs to: 18:00 to 18:00, named after the morning. */
export const nightOf = (at: number) => (minuteOfDay(at) >= 18 * 60 ? addDays(dayKey(at), 1) : dayKey(at));

export interface Samples {
  nights: Map<string, SleepPart[]>;
  steps: Map<string, number>;
  pulse: Map<string, number>;
  /** Lines that made no sense, so a mistake in the Shortcut can be seen. */
  unread: number;
}

export function readSamples(text: string, now: number): Samples {
  const out: Samples = { nights: new Map(), steps: new Map(), pulse: new Map(), unread: 0 };
  const pulses = new Map<string, number[]>();
  // Split at the word that starts each line, so it doesn't matter how Shortcuts joined them.
  const lines = text.split(/[\r\n]+|(?=\b(?:sleep|steps|heart)\s*\|)/i).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const [name, ...cells] = line.split("|").map((c) => c.trim());
    const from = readDate(cells[0] ?? "");
    const ok = from !== null && from > 1_577_836_800_000 && from <= now + 60_000 && (() => {
      if (/^sleep$/i.test(name!)) {
        const to = readDate(cells[1] ?? "");
        const stage = readStage(cells[2] ?? "");
        if (to === null || stage === null || to < from || to - from > MAX_PART_MS || to > now + 60_000) return false;
        // Phone dates have no seconds, so a stage under a minute can come out empty.
        if (to > from) { const on = nightOf(from); out.nights.set(on, [...(out.nights.get(on) ?? []), { from, to, stage }]); }
        return true;
      }
      const value = readNumber(cells[1] ?? "");
      if (value === null) return false;
      const on = dayKey(from);
      if (/^steps$/i.test(name!)) { out.steps.set(on, (out.steps.get(on) ?? 0) + value); return true; }
      if (/^heart$/i.test(name!) && value >= MIN_BPM && value <= MAX_BPM) { pulses.set(on, [...(pulses.get(on) ?? []), value]); return true; }
      return false;
    })();
    if (!ok) out.unread++;
  }
  // "In the last 7 days" can start halfway through a day, so the first day's count may be short.
  if (out.steps.size > 1) out.steps.delete([...out.steps.keys()].sort()[0]!);
  for (const [on, n] of out.steps) {
    if (n <= MAX_STEPS_A_DAY) out.steps.set(on, Math.round(n));
    else { out.steps.delete(on); out.unread++; }
  }
  for (const [on, all] of pulses) out.pulse.set(on, Math.round(all.reduce((a, b) => a + b, 0) / all.length));
  for (const [on, parts] of out.nights) out.nights.set(on, tidy(parts));
  return out;
}

/** In order, without repeats, and with touching parts of the same stage joined. */
function tidy(parts: readonly SleepPart[]): SleepPart[] {
  const out: SleepPart[] = [];
  const last = new Map<SleepStage, SleepPart>();
  for (const p of [...parts].sort((a, b) => a.from - b.from || a.to - b.to)) {
    const before = last.get(p.stage);
    if (before && p.from <= before.to) before.to = Math.max(before.to, p.to);
    else { const own = { ...p }; out.push(own); last.set(p.stage, own); }
  }
  return out.slice(0, MAX_PARTS);
}

/**
 * A night sent again. The new samples replace the old from where they start;
 * anything earlier is kept, because "in the last 3 days" can cut a night short.
 */
export function mergeNight(old: readonly SleepPart[], fresh: readonly SleepPart[]): SleepPart[] {
  const start = Math.min(...fresh.map((p) => p.from));
  return tidy([...old.filter((p) => p.from < start), ...fresh]);
}

/* ---------- what the app shows ---------- */

export interface Night { on: string; parts: SleepPart[]; ms: number; /** Only "in bed" is known, not whether Dan slept. */ bedOnly: boolean; spans: Span[] }
/** A sleep from the button, or typed in. */
export interface Slept { id: string; from: number; to: number | null }
export interface Health { nights: Night[]; /** Dan's own log, oldest first. */ log: Slept[]; steps: { on: string; steps: number }[]; pulse: { on: string; bpm: number }[] }

function union(spans: readonly Span[]): Span[] {
  const out: Span[] = [];
  for (const { from, to } of [...spans].sort((a, b) => a.from - b.from)) {
    const last = out[out.length - 1];
    if (last && from <= last.to) last.to = Math.max(last.to, to);
    else out.push({ from, to });
  }
  return out;
}

function night({ on, parts }: HealthBodies["health.sleep"]): Night {
  const asleep = parts.filter((p) => p.stage !== "awake" && p.stage !== "bed");
  const spans = union(asleep.length ? asleep : parts.filter((p) => p.stage === "bed"));
  return { on, parts, spans, bedOnly: !asleep.length, ms: spans.reduce((n, s) => n + s.to - s.from, 0) };
}

/** The latest version of each sleep Dan logged, without deleted ones. */
function foldSlept(records: readonly EntRecord[]): Slept[] {
  const gone = new Set(records.filter((r) => r.kind === "sleep.delete").map((r) => r.ref));
  const byId = new Map<string, EntRecord>();
  for (const r of records) {
    if (r.kind !== "sleep.log" || gone.has(r.ref)) continue;
    const had = byId.get(r.ref);
    if (!had || r.createdAt > had.createdAt || (r.createdAt === had.createdAt && r.id > had.id)) byId.set(r.ref, r);
  }
  return [...byId].map(([id, r]) => ({ id, ...(r.body as HealthBodies["sleep.log"]) })).sort((a, b) => a.from - b.from);
}

/** After this long asleep, Dan probably forgot to tap when he woke. */
export const FORGOT_MS = 14 * 3_600_000;
/** The sleep still going, if any. */
export const sleeping = (h: Health): Slept | null => h.log.filter((s) => s.to === null).at(-1) ?? null;

/** Typed times as a sleep: "23:10" to "07:00" on the day Dan woke. A bedtime later than the wake time was the evening before. */
export function sleepTimes(wokeOn: string, from: number, to: number): Span {
  return { from: londonInstant(from >= to ? addDays(wokeOn, -1) : wokeOn, from), to: londonInstant(wokeOn, to) };
}

/** Everything known, oldest first, with the latest record for each day. */
export function foldHealth(records: readonly EntRecord[]): Health {
  const latest = <K extends "health.sleep" | "health.steps" | "health.pulse">(kind: K): HealthBodies[K][] => {
    const byDay = new Map<string, EntRecord>();
    for (const r of records) {
      if (r.kind !== kind) continue;
      const on = (r.body as { on: string }).on;
      const had = byDay.get(on);
      if (!had || r.createdAt > had.createdAt || (r.createdAt === had.createdAt && r.id > had.id)) byDay.set(on, r);
    }
    return [...byDay].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, r]) => r.body as HealthBodies[K]);
  };
  const log = foldSlept(records);
  const mine = new Map<string, SleepPart[]>();
  for (const { from, to } of log) if (to !== null) mine.set(nightOf(from), [...(mine.get(nightOf(from)) ?? []), { from, to, stage: "asleep" }]);
  // What Dan logged beats what a phone guessed for the same night.
  const nights = [...latest("health.sleep").filter((n) => !mine.has(n.on)), ...[...mine].map(([on, parts]) => ({ on, parts }))];
  return { log, nights: nights.sort((a, b) => (a.on < b.on ? -1 : 1)).map(night).filter((n) => n.ms > 0), steps: latest("health.steps"), pulse: latest("health.pulse") };
}
