/**
 * What Nexus may do (R5, D-057): propose new records for Dan to confirm.
 * The everyday actions it does at once are in deeds.ts (D-090).
 *
 * This list is the whole of Nexus's reach. It can only ever add a workout, a
 * stretch, a Chronos block, a revision tick, a football match, a test result
 * or a quote for Athena. It cannot edit or delete anything, award XP, accept quests or touch
 * any other record: XP still comes only from the records themselves (D-029,
 * D-053), exactly as if Dan had typed them. Every action is checked by the
 * same validation every record passes, before it is shown and again when it
 * is saved.
 */
import { blockTitle, londonInstant, minuteOfDay, showClock, subjectNamed, type Activity, type BlockBody } from "../chronos";
import { dayKey } from "../day";
import { validateRecord, type RecordBodies, type RecordKind } from "../records";
import { formatValue, type MatchBody, type ResultBody, type SportTest } from "../sport";
import type { StretchBody, WorkoutBody } from "../athlete";
import type { EntryBody } from "../athena";
import { subject, topicTitle } from "../academy/subjects";

export type NexusAction =
  | { type: "workout"; body: WorkoutBody }
  | { type: "stretch"; body: StretchBody }
  | { type: "block"; body: BlockBody }
  | { type: "revision"; body: RecordBodies["revision.tick"] }
  | { type: "match"; body: MatchBody }
  | { type: "result"; body: ResultBody }
  | { type: "quote"; body: EntryBody };

export type NexusActionType = NexusAction["type"];

/** The record kind each action becomes. Nothing else can be written by Nexus. */
export const ACTION_KINDS = {
  workout: "workout.create",
  stretch: "stretch.done",
  block: "block.create",
  revision: "revision.tick",
  match: "match.create",
  result: "result.create",
  quote: "entry.set",
} as const satisfies Record<NexusActionType, RecordKind>;

/** What Nexus knows on the device when it turns words into actions. */
export interface NexusWorld {
  now: number;
  /** Chronos activities Dan can pick (built-in and his own). */
  activities: readonly Activity[];
  /** Workouts, Football and Athletics tests not hidden. */
  tests: readonly SportTest[];
  /** Exercise names already in the workout log, so "pushups" becomes Dan's "Push-ups". */
  exercises: readonly string[];
}

const PLACEHOLDER_ID = "00000000-0000-7000-8000-00000000ffff";

/** The record an action would save, or the reason it would be refused. */
export function checkAction(action: NexusAction, now: number): { ok: true } | { ok: false; problem: string } {
  const kind = ACTION_KINDS[action.type];
  if (!kind) return { ok: false, problem: "Nexus cannot do that" };
  if (action.type === "quote" && action.body.type !== "quote") return { ok: false, problem: "Nexus can only save quotes" };
  const v = validateRecord({ id: PLACEHOLDER_ID, kind, ref: PLACEHOLDER_ID, deviceId: PLACEHOLDER_ID, createdAt: now, body: action.body });
  return v.ok ? { ok: true } : { ok: false, problem: v.problem };
}

const when = (at: number, now: number) => {
  const day = dayKey(at);
  const today = dayKey(now);
  const clock = showClock(minuteOfDay(at));
  if (day === today) return `today ${clock}`;
  const label = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short" }).format(at);
  return `${label} ${clock}`;
};

const setsText = (sets: WorkoutBody["exercises"][number]["sets"]) => {
  if (sets.length === 0) return "no sets";
  const same = sets.every((s) => s.reps === sets[0]!.reps && s.kg === sets[0]!.kg && s.seconds === sets[0]!.seconds);
  const one = (s: (typeof sets)[number]) => (s.seconds ? `${s.seconds}s` : `${s.reps}`) + (s.kg ? ` @ ${s.kg} kg` : "");
  return same ? `${sets.length} × ${one(sets[0]!)}` : sets.map(one).join(", ");
};

/** One plain line for the confirm preview, e.g. "Log workout: Push-ups 3 × 15". */
export function describeAction(action: NexusAction, world: Pick<NexusWorld, "now" | "activities" | "tests">): string {
  switch (action.type) {
    case "workout": {
      const b = action.body;
      const list = b.exercises.map((e) => `${e.name} ${setsText(e.sets)}`).join("; ");
      return `Log workout${b.title ? ` "${b.title}"` : ""}: ${list}${b.minutes ? ` (${b.minutes} min)` : ""}, ${when(b.at, world.now)}`;
    }
    case "stretch":
      return `Tick off ${action.body.kind} stretch, ${when(action.body.at, world.now)}`;
    case "block": {
      const b = action.body;
      return `Plan ${blockTitle(b, world.activities)}, ${when(b.start, world.now)}–${showClock(minuteOfDay(b.end))}`;
    }
    case "revision": {
      const spec = subject(action.body.subject);
      const title = spec ? topicTitle(spec, action.body.topic) ?? action.body.topic : action.body.topic;
      return `Tick revision: ${title} (${spec?.name ?? action.body.subject}), ${action.body.on === dayKey(world.now) ? "today" : action.body.on}`;
    }
    case "match": {
      const m = action.body;
      const score = m.scoreFor !== undefined ? ` ${m.scoreFor}–${m.scoreAgainst}` : "";
      const opp = m.opponent ? ` vs ${m.opponent}` : "";
      return `Log match${opp}:${score} ${m.minutes} min, ${m.goals} goal${m.goals === 1 ? "" : "s"}, ${m.assists} assist${m.assists === 1 ? "" : "s"}, ${when(m.at, world.now)}`;
    }
    case "quote":
      return `Save quote: “${action.body.text}”${action.body.credit ? `, ${action.body.credit}` : ""}`;
    case "result": {
      const t = world.tests.find((x) => x.id === action.body.testId);
      return `Log result: ${t?.name ?? "test"} ${t ? formatValue(action.body.value, t.unit) : action.body.value}, ${when(action.body.at, world.now)}`;
    }
  }
}

/** A quote as an Athena entry. Dan can file it afterwards. */
export const quoteAction = (text: string, credit: string): NexusAction => ({
  type: "quote",
  body: { type: "quote", title: "", text: text.trim(), credit: credit.trim(), source: null, chapter: null, folder: null, section: null, favourite: false },
});

/* ---------- days and times in what Dan says ---------- */

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** A London day from "today", "tomorrow", "yesterday", a weekday ("thursday": the next one, or today) or "2027-01-05". */
export function resolveDay(text: string | undefined | null, now: number): string | null {
  const today = dayKey(now);
  const t = (text ?? "").trim().toLowerCase();
  if (!t || t === "today" || t === "tonight" || t === "this evening" || t === "this morning") return today;
  if (t === "tomorrow") return shift(today, 1);
  if (t === "yesterday") return shift(today, -1);
  if (/^20\d\d-\d\d-\d\d$/.test(t)) return t;
  const w = WEEKDAYS.findIndex((d) => t === d || t === d.slice(0, 3) || t === `on ${d}` || t === `next ${d}`);
  if (w >= 0) {
    const dow = new Date(`${today}T12:00:00Z`).getUTCDay();
    let ahead = (w - dow + 7) % 7;
    if (t.startsWith("next ") && ahead === 0) ahead = 7;
    return shift(today, ahead);
  }
  return null;
}

/** A day something already happened: "on Tuesday" is then the last one, not the next. */
export function resolvePastDay(text: string | undefined | null, now: number): string | null {
  const day = resolveDay(text, now);
  return day && day > dayKey(now) && /(?:mon|tues|wednes|thurs|fri|satur|sun)(?:day)?$/i.test((text ?? "").trim()) ? shift(day, -7) : day;
}

function shift(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

/** "16:00", "4pm", "4:30 pm", "16" → minutes after midnight; null if not a time. */
export function resolveClock(text: string | undefined | null): number | null {
  const m = /^\s*(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\s*$/i.exec(text ?? "");
  if (!m) return null;
  let h = Number(m[1]);
  const mi = Number(m[2] ?? 0);
  const ap = m[3]?.toLowerCase();
  if (mi > 59 || h > 23 || (ap && (h < 1 || h > 12))) return null;
  if (ap === "pm" && h < 12) h += 12;
  if (ap === "am" && h === 12) h = 0;
  return h * 60 + mi;
}

/**
 * When something Dan logs happened: the clock time on the day if given;
 * otherwise now for today, or midday for another day. Never in the future.
 */
export function loggedAt(day: string, clock: number | null, now: number): number {
  const at = clock !== null ? londonInstant(day, clock) : day === dayKey(now) ? now : londonInstant(day, 12 * 60);
  return Math.min(at, now);
}

/** Finds an activity by name ("revision", "past paper", "workout"), Dan's own included. */
export function findActivity(name: string, activities: readonly Activity[]): Activity | undefined {
  const n = norm(name);
  const subject = subjectNamed(name);
  return (subject && activities.find((a) => a.id === subject.id)) ?? activities.find((a) => norm(a.name) === n) ?? activities.find((a) => norm(a.name).startsWith(n) || n.startsWith(norm(a.name)));
}

/** Finds a test by name, loosely ("30m sprint", "sprint 30 m"). */
export function findTest(name: string, tests: readonly SportTest[]): SportTest | undefined {
  const n = norm(name);
  const exact = tests.find((t) => norm(t.name) === n);
  if (exact) return exact;
  const words = n.split(" ").filter(Boolean);
  const scored = tests
    .map((t) => ({ t, hits: words.filter((w) => norm(t.name).includes(w)).length }))
    .filter((x) => x.hits === words.length && x.hits > 0);
  return scored.length === 1 ? scored[0]!.t : undefined;
}

/** Dan's existing name for an exercise, if he has used it ("pushups" → "Push-ups"); otherwise a tidy version of what he said. */
export function exerciseName(said: string, known: readonly string[]): string {
  const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/s$/, "");
  const hit = known.find((k) => squash(k) === squash(said));
  if (hit) return hit;
  const t = said.trim().replace(/\s+/g, " ");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

