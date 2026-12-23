/**
 * The skill plan (D-072): week-by-week tracks for learning something, such as
 * piano or chess. Each step has a goal, what to practise and a test. A step
 * that is not passed stays, so falling behind carries work forward instead of
 * piling it up, and each track moves on its own.
 *
 * The plan is Dan's data: it loads from a file and lives in records.
 */
import { addDays, mondayOf } from "./chronos";
import { dayKey } from "./day";
import type { EntRecord } from "./records";

export const MAX_TRACK_NAME = 40;
export const MAX_STEPS = 52;
export const MAX_STEP_TEXT = 600;
export const MAX_TRACK_NOTE = 600;

export interface Step {
  goal: string;
  practice: string;
  /** How Dan knows he can move on. */
  test: string;
  resource?: { name: string; url: string };
}
export interface TrackBody {
  name: string;
  /** Where it sits in the list, from 0. */
  order: number;
  /** The Monday the plan starts. */
  start: string;
  /** How every session runs. */
  note?: string;
  steps: Step[];
  /** The step for a light week such as mocks: optional, and never in the way of the others. */
  light?: Step;
  /** The Monday of the light week, or null if there is none. */
  lightWeek: string | null;
}
/** `step` counts from 0. Latest per step wins; passed: false takes a pass back. */
export interface TrackResultBody { step: number; passed: boolean }

export interface Track extends TrackBody {
  id: string;
  /** When each step was passed, or null. */
  passedAt: (number | null)[];
}

export type TrackNow =
  | { state: "before"; index: 0; step: Step }
  | { state: "light"; index: null; step: Step }
  | { state: "step"; index: number; step: Step }
  /** Passed this week: the next step opens on Monday. */
  | { state: "passed"; index: number; step: Step }
  | { state: "done"; index: null; step: null };

const newer = (a: EntRecord, b: EntRecord | undefined) => !b || a.createdAt > b.createdAt || (a.createdAt === b.createdAt && a.id > b.id);

/** A plan set up from Entelechy's own starters (skill-plans.ts). */
export const isStarter = (id: string) => id.startsWith("00000000-0000-7000-8000-0000000b");

export function foldTracks(records: readonly EntRecord[]): Track[] {
  const bodies = new Map<string, EntRecord<"track.set">>();
  const results = new Map<string, EntRecord<"track.result">>();
  for (const r of records) {
    if (r.kind === "track.set" && newer(r, bodies.get(r.ref))) bodies.set(r.ref, r as EntRecord<"track.set">);
    if (r.kind === "track.result") {
      const key = `${r.ref}/${(r.body as TrackResultBody).step}`;
      if (newer(r, results.get(key))) results.set(key, r as EntRecord<"track.result">);
    }
  }
  // A plan of Dan's own replaces the starter of the same name.
  const own = new Set([...bodies].filter(([id]) => !isStarter(id)).map(([, r]) => r.body.name.toLowerCase()));
  return [...bodies].filter(([id, r]) => !isStarter(id) || !own.has(r.body.name.toLowerCase())).map(([id, r]) => ({
    ...r.body, id,
    passedAt: r.body.steps.map((_, i) => { const x = results.get(`${id}/${i}`); return x?.body.passed ? x.createdAt : null; }),
  })).sort((a, b) => a.order - b.order || (a.id < b.id ? -1 : 1));
}

/** What a track asks of Dan on a day: the first step not passed yet, at most one new step a week. */
export function trackNow(t: Track, today: string): TrackNow {
  const monday = mondayOf(today);
  if (today < t.start) return { state: "before", index: 0, step: t.steps[0]! };
  if (t.light && t.lightWeek === monday) return { state: "light", index: null, step: t.light };
  const next = t.passedAt.findIndex((p) => p === null);
  const last = next === -1 ? t.steps.length - 1 : next - 1;
  if (last >= 0 && mondayOf(dayKey(t.passedAt[last]!)) >= monday) return { state: "passed", index: last, step: t.steps[last]! };
  if (next === -1) return { state: "done", index: null, step: null };
  return { state: "step", index: next, step: t.steps[next]! };
}

/** The Mondays a light week can be moved to: the plan's own weeks. */
export const lightWeekChoices = (t: TrackBody) =>
  Array.from({ length: t.steps.length + (t.light ? 1 : 0) }, (_, i) => addDays(t.start, i * 7));

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max && v === v.trim();
const onlyKeys = (o: Record<string, unknown>, keys: string[]) => Object.keys(o).every((k) => keys.includes(k));
const isMonday = (v: unknown): v is string =>
  typeof v === "string" && /^20[2-9]\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(`${v}T12:00:00Z`)) && mondayOf(v) === v;

function stepProblem(s: unknown): string | null {
  if (!isObject(s) || !onlyKeys(s, ["goal", "practice", "test", "resource"])) return "bad step";
  if (!isText(s.goal, MAX_STEP_TEXT) || !isText(s.practice, MAX_STEP_TEXT) || !isText(s.test, MAX_STEP_TEXT)) return "bad step text";
  if (s.resource !== undefined) {
    // Shown as a link, so only ordinary web addresses.
    if (!isObject(s.resource) || !onlyKeys(s.resource, ["name", "url"]) || !isText(s.resource.name, MAX_TRACK_NAME)) return "bad resource";
    if (!isText(s.resource.url, 300) || !/^https:\/\/[^\s]+$/.test(s.resource.url)) return "bad link";
  }
  return null;
}

/** What is wrong with a track, or null. */
export function trackProblem(b: Record<string, unknown>): string | null {
  if (!onlyKeys(b, ["name", "order", "start", "note", "steps", "light", "lightWeek"])) return "unexpected field";
  if (!isText(b.name, MAX_TRACK_NAME)) return "bad name";
  if (!Number.isInteger(b.order) || (b.order as number) < 0 || (b.order as number) > 50) return "bad order";
  if (!isMonday(b.start)) return "start must be a Monday";
  if (b.note !== undefined && !isText(b.note, MAX_TRACK_NOTE)) return "bad note";
  if (!Array.isArray(b.steps) || b.steps.length < 1 || b.steps.length > MAX_STEPS) return "bad steps";
  if (b.lightWeek !== null && (!isMonday(b.lightWeek) || b.light === undefined)) return "bad light week";
  for (const s of b.light === undefined ? b.steps : [...(b.steps as unknown[]), b.light]) { const p = stepProblem(s); if (p) return p; }
  return null;
}
