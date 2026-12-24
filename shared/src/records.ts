/**
 * Records: the unit of storage and sync (R4/R7, D-048).
 *
 * Every change Dan makes is a small, immutable record with an ID made on the
 * device. Records are only ever added, never edited or deleted: a correction
 * is a new record (D-029). Devices and the server store the same records, so
 * the same validation runs on both.
 */
import { isId } from "./ids";
import type { TimerEventType } from "./timer";
import { subject, topicOnComponent } from "./academy/subjects";
import { MAX_PRACTICE_MIN, MAX_PRACTICE_TITLE, MIN_PRACTICE_MIN, MAX_QUOTE_AUTHOR, MAX_QUOTE_TEXT, PRACTICE_DOMAINS, type PracticeBody, type QuoteBody } from "./practice";
import { QUEST_KINDS, MAX_QUEST_TARGET, type QuestBody } from "./progression/quest-kinds";
import {
  MAX_EXERCISE_NAME, MAX_EXERCISES, MAX_KG, MAX_MOVE_NAME, MAX_MOVES, MAX_REPS, MAX_SET_SECONDS, MAX_SETS, MAX_WORKOUT_MIN, MAX_WORKOUT_TITLE,
  MOVE_SECONDS, STRETCH_KINDS, type RoutineBody, type StretchBody, type WorkoutBody,
} from "./athlete";
import {
  isStatOf, MAX_BOARD_NAME, MAX_MATCH_GOALS, MAX_MATCH_MIN, MAX_NOTE, MAX_OPPONENT, MAX_POSITION, MAX_RECOVERY_NOTE, MAX_RESULT_VALUE, MAX_TEST_NAME,
  MAX_TOKEN_LABEL, MAX_TOKENS, SECTIONS, SIDES, UNITS, type BoardBody, type MatchBody, type RecoveryBody, type ResultBody, type Section, type TestBody,
} from "./sport";
import { MAX_STEPS, trackProblem, type TrackBody, type TrackResultBody } from "./tracks";
import { isPlanItemId, planWeekProblem, type PlanDoneBody, type PlanWeekBody } from "./academy/plan";
import { SKILL_KINDS, skillProblem, type SkillBodies } from "./skills";
import { HEALTH_KINDS, healthProblem, type HealthBodies } from "./health";
import { slotsProblem, type Slot, type TemplateDayBody } from "./week-template";
import {
  ENTRY_TYPES, MAX_CHAPTER, MAX_CREDIT, MAX_EMOJI, MAX_ENTRY_TEXT, MAX_ENTRY_TITLE, MAX_SHELF_NAME, MAX_SOURCE_AUTHOR, MAX_SOURCE_TITLE, SOURCE_TYPES, tidyUrl,
  type EntryBody, type FolderBody, type PlaceBody, type ReadingBody, type SectionBody, type SourceBody,
} from "./athena";
import { MAX_TODO_TITLE, TODO_LISTS, type TodoBody } from "./todos";
import { ACTIVITY_KINDS, BLOCK_SUBJECTS, MAX_ACTIVITY_NAME, MAX_BLOCK_MS, type ActivityBody, type BlockBody } from "./chronos";

/** One question part of a paper: its label ("3b"), marks available and one or two topic codes. */
export interface PaperPart {
  label: string;
  marks: number;
  topics: string[];
}
/** A paper and its mapping. An edit carries the whole paper again and replaces it (R10). */
export interface PaperBody {
  subject: string;
  component: string;
  /** Series or source, e.g. "June 2023". */
  series: string;
  parts: PaperPart[];
}
export type SatCondition = "timed" | "untimed" | "help";
/** Why marks were lost on a part (D-025): a careless slip, the wrong method, a topic not known, or the clock. */
export type MistakeType = "slip" | "method" | "knowledge" | "time";

/** What each kind of record carries. */
export interface RecordBodies extends SkillBodies, HealthBodies {
  /**
   * One event of a focus session. `ref` is the session ID. A start may carry
   * the planned length in minutes, which Sanctuary counts down to (D-049);
   * focus is still the unpaused time actually spent (D-031).
   */
  "timer.event": { type: TimerEventType; at: number; activityId?: string; plannedMin?: number };
  /** Cut a finished session's focus at `end` (D-031). `ref` is the session ID. Latest wins. */
  "timer.trim": { end: number };
  /** Confirm a session over three hours (D-023). `ref` is the session ID. */
  "timer.confirm": Record<string, never>;
  /** Leave a session out of all totals, e.g. the loser of an overlap. `ref` is the session ID. */
  "timer.discard": Record<string, never>;
  /** Which subject a session was for, or null to clear it (D-081). `ref` is the session ID. Latest wins. */
  "timer.subject": { subject: string | null };
  /** A new paper and its mapping. `ref` is the paper ID (D-027: re-sits reuse it). */
  "paper.create": PaperBody;
  /** A corrected paper: the whole paper again, latest wins. `ref` is the paper ID. */
  "paper.edit": PaperBody;
  /** Hide a paper and its attempts from every figure. `ref` is the paper ID. */
  "paper.delete": Record<string, never>;
  /** Dan sat a paper (D-025). `ref` is the attempt ID; `satOn` is a London day, or null for an old paper with no date. */
  "attempt.create": { paperId: string; condition: SatCondition; satOn: string | null };
  /**
   * Marks for some parts: a score or "skip" (D-033), and optional mistake
   * types (D-025), where null clears a part's type. Latest per part wins.
   * `ref` is the attempt ID.
   */
  "attempt.marks": { marks: Record<string, number | "skip">; mistakes?: Record<string, MistakeType | null> };
  /** Hide an attempt. `ref` is the attempt ID. */
  "attempt.delete": Record<string, never>;
  /** Dan revised a topic on a London day (D-018). `ref` is the tick's own ID. */
  "revision.tick": { subject: string; topic: string; on: string };
  /** Undo a tick. `ref` is the tick ID. */
  "revision.delete": Record<string, never>;
  /** Dan tried a past-paper question again: right, wrong, or leave it out from now on (D-096). `ref` is the redo's own ID. */
  "redo.done": { attemptId: string; part: string; result: "right" | "wrong" | "drop"; on: string };
  /** Undo a redo. `ref` is its ID. */
  "redo.delete": Record<string, never>;
  /** Dan's date for one exam paper; latest wins per subject and component. `ref` is the record's own ID. */
  "exam.set": { subject: string; component: string; day: string | null; session: "AM" | "PM" };
  /** One week of the revision plan: every item again, latest wins per week, empty to take it out (D-095). `ref` is the record's own ID. */
  "plan.week": PlanWeekBody;
  /** Dan ticked a plan item that has no topics, or unticked it. Latest per item wins. `ref` is the record's own ID. */
  "plan.done": PlanDoneBody;
  /** A planned block in Chronos (D-016). `ref` is the block ID. */
  "block.create": BlockBody;
  /** A moved or changed block: the whole block again, latest wins. */
  "block.edit": BlockBody;
  /** Take a block off the plan. `ref` is the block ID. */
  "block.delete": Record<string, never>;
  /** A to-do on a day's or a week's list (D-065). `ref` is the to-do ID. */
  "todo.create": TodoBody;
  /** A renamed, moved or carried to-do: the whole to-do again, latest wins. */
  "todo.edit": TodoBody;
  /** Dan ticked a to-do off, or unticked it. Latest wins; the record's own time is when. */
  "todo.tick": { done: boolean };
  /** Delete or drop a to-do. `ref` is its ID. */
  "todo.delete": Record<string, never>;
  /** One weekday of the weekly routine: every slot again, latest wins per day (D-068). `ref` is the record's own ID. */
  "template.day": TemplateDayBody;
  /** A skill plan track (D-072): the whole track again, latest wins. `ref` is the track ID. */
  "track.set": TrackBody;
  /** Dan passed a step's test, or took a pass back. Latest per step wins. `ref` is the track ID. */
  "track.result": TrackResultBody;
  /** Dan's own activity for Chronos (R10). `ref` is the activity ID. */
  "activity.create": ActivityBody;
  /** A changed activity: the whole activity again, latest wins. */
  "activity.edit": ActivityBody;
  /** Hide an activity from the pickers, built-in ones too. `ref` is its ID. */
  "activity.delete": Record<string, never>;
  /** A chess or piano practice item (D-022). `ref` is the item ID. */
  "practice.create": PracticeBody;
  /** A changed practice item: the whole item again, latest wins. */
  "practice.edit": PracticeBody;
  /** Take an item off the practice list. `ref` is the item ID. */
  "practice.delete": Record<string, never>;
  /** One of Dan's quotes for Transmission (D-020). `ref` is the quote ID. */
  "quote.create": QuoteBody;
  /** Remove a quote. `ref` is the quote ID. */
  "quote.delete": Record<string, never>;
  /** A book or article in Athena (D-078): all its details again, latest wins. `ref` is the source ID. */
  "source.set": SourceBody;
  /** Where Dan is in it, latest wins. */
  "source.place": PlaceBody;
  /** Take a source off the shelves. Its writing stays. */
  "source.delete": Record<string, never>;
  /** A note, character or quote: the whole entry again, latest wins. `ref` is the entry ID. */
  "entry.set": EntryBody;
  "entry.delete": Record<string, never>;
  /** One of Dan's folders. Deleting it leaves what was in it unfiled. */
  "folder.set": FolderBody;
  "folder.delete": Record<string, never>;
  /** A section of quotes, built-in or Dan's own. */
  "section.set": SectionBody;
  "section.delete": Record<string, never>;
  /** What a focus session was spent reading, and the chapter reached. Latest wins. `ref` is the session ID. */
  "reading.set": ReadingBody;
  /** Dan accepted a weekly quest (D-054). `ref` is the quest ID. The target is fixed when accepted. */
  "quest.accept": QuestBody;
  /** Dan gave up a quest he accepted; no penalty. `ref` is the quest ID. */
  "quest.drop": Record<string, never>;
  /** The title Dan wears under his level, or null for the default. Latest wins. `ref` is the record's own ID. */
  "title.wear": { titleId: string | null };
  /** Dan's morning or night stretch routine: every move again, latest wins per kind (D-055). `ref` is the record's own ID. */
  "routine.set": RoutineBody;
  /** Dan did (or ticked off) a stretch routine. `ref` is the log's ID. */
  "stretch.done": StretchBody;
  /** A logged workout (D-055). `ref` is the workout ID. */
  "workout.create": WorkoutBody;
  /** A corrected workout: the whole workout again, latest wins. */
  "workout.edit": WorkoutBody;
  /** Remove a stretch or workout log, and what it earned. `ref` is its ID. */
  "athlete.delete": Record<string, never>;
  /** A Workouts, Football or Athletics test, built-in (to edit it) or Dan's own: the whole test, latest wins (D-056). `ref` is the test ID. */
  "sporttest.set": TestBody;
  /** A result of one test (D-056). `ref` is the result ID. */
  "result.create": ResultBody;
  /** A corrected result: the whole result again, latest wins. */
  "result.edit": ResultBody;
  /** A football match Dan played (D-056). `ref` is the match ID. */
  "match.create": MatchBody;
  /** A corrected match: the whole match again, latest wins. */
  "match.edit": MatchBody;
  /** A tactics board: every token again on each save, latest wins (D-056). `ref` is the board ID. */
  "board.set": BoardBody;
  /** A dated recovery note (D-056). `ref` is the note ID. */
  "recovery.create": RecoveryBody;
  /** A corrected recovery note, latest wins. */
  "recovery.edit": RecoveryBody;
  /** Hide a test (built-in ones too), or remove a result, match, board or recovery note. `ref` is its ID. */
  "sport.delete": Record<string, never>;
}

export type RecordKind = keyof RecordBodies;

export interface EntRecord<K extends RecordKind = RecordKind> {
  id: string;
  kind: K;
  /** The thing this record is about (a session ID, a paper ID...). */
  ref: string;
  deviceId: string;
  /** Device clock when made, ms UTC. For display and tie-breaks only. */
  createdAt: number;
  body: RecordBodies[K];
}

export const RECORD_KINDS: readonly RecordKind[] = [
  "timer.event",
  "timer.trim",
  "timer.confirm",
  "timer.discard",
  "timer.subject",
  "paper.create",
  "paper.edit",
  "paper.delete",
  "attempt.create",
  "attempt.marks",
  "attempt.delete",
  "revision.tick",
  "revision.delete",
  "redo.done",
  "redo.delete",
  "exam.set",
  "plan.week",
  "plan.done",
  "block.create",
  "block.edit",
  "block.delete",
  "todo.create",
  "todo.edit",
  "todo.tick",
  "todo.delete",
  "template.day",
  "track.set",
  "track.result",
  "activity.create",
  "activity.edit",
  "activity.delete",
  "practice.create",
  "practice.edit",
  "practice.delete",
  "quote.create",
  "quote.delete",
  "source.set",
  "source.place",
  "source.delete",
  "entry.set",
  "entry.delete",
  "folder.set",
  "folder.delete",
  "section.set",
  "section.delete",
  "reading.set",
  "quest.accept",
  "quest.drop",
  "title.wear",
  "routine.set",
  "stretch.done",
  "workout.create",
  "workout.edit",
  "athlete.delete",
  "sporttest.set",
  "result.create",
  "result.edit",
  "match.create",
  "match.edit",
  "board.set",
  "recovery.create",
  "recovery.edit",
  "sport.delete",
  ...SKILL_KINDS,
  ...HEALTH_KINDS,
];

/** Part labels: a question number then letters or roman numerals, e.g. "3", "3b", "3bii". */
export const PART_LABEL = /^[0-9]{1,2}[a-z]{0,6}$/;
const CONDITIONS = new Set(["timed", "untimed", "help"]);
const MISTAKES = new Set(["slip", "method", "knowledge", "time"]);
const isDay = (v: unknown): v is string => typeof v === "string" && /^20[2-9][0-9]-[01][0-9]-[0-3][0-9]$/.test(v);
const onlyKeys = (o: Record<string, unknown>, keys: string[]) => Object.keys(o).every((k) => keys.includes(k));

function checkPaper(body: Record<string, unknown>): string | null {
  if (!onlyKeys(body, ["subject", "component", "series", "parts"])) return "unexpected field";
  const spec = typeof body.subject === "string" ? subject(body.subject) : undefined;
  if (!spec) return "unknown subject";
  const component = body.component;
  if (typeof component !== "string" || !spec.components[component]) return "unknown component";
  if (typeof body.series !== "string" || body.series.trim().length === 0 || body.series.length > 60) return "bad series";
  if (!Array.isArray(body.parts) || body.parts.length < 1 || body.parts.length > 80) return "bad parts";
  const seen = new Set<string>();
  for (const part of body.parts as unknown[]) {
    if (!isObject(part) || !onlyKeys(part, ["label", "marks", "topics"])) return "bad part";
    const { label, marks, topics } = part;
    if (typeof label !== "string" || !PART_LABEL.test(label) || seen.has(label)) return "bad part label";
    seen.add(label);
    if (!Number.isInteger(marks) || (marks as number) < 1 || (marks as number) > 40) return "bad part marks";
    if (!Array.isArray(topics) || topics.length < 1 || topics.length > 2 || new Set(topics).size !== topics.length) return "bad part topics";
    if (!topics.every((t) => typeof t === "string" && topicOnComponent(spec, component, t))) return "topic not on this paper";
  }
  return null;
}

const TIMER_TYPES = new Set(["start", "pause", "resume", "finish"]);
/** Reject times outside 2020–2100: catches seconds-vs-milliseconds mistakes. */
const isTime = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v > 1_577_836_800_000 && v < 4_102_444_800_000;
/** A string with no leading or trailing spaces, at most `max` long (may be empty). */
const isTrimmed = (v: unknown, max: number): v is string => typeof v === "string" && v.length <= max && v === v.trim();
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const isInt = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

function checkWorkout(body: Record<string, unknown>): string | null {
  if (!onlyKeys(body, ["at", "title", "exercises", "minutes"])) return "unexpected field";
  if (!isTime(body.at)) return "bad time";
  if (!isTrimmed(body.title, MAX_WORKOUT_TITLE)) return "bad title";
  if (body.minutes !== undefined && !isInt(body.minutes, 1, MAX_WORKOUT_MIN)) return "bad length";
  if (!Array.isArray(body.exercises) || body.exercises.length < 1 || body.exercises.length > MAX_EXERCISES) return "bad exercises";
  for (const ex of body.exercises as unknown[]) {
    if (!isObject(ex) || !onlyKeys(ex, ["name", "sets"])) return "bad exercise";
    if (!isTrimmed(ex.name, MAX_EXERCISE_NAME) || !ex.name) return "bad exercise name";
    if (!Array.isArray(ex.sets) || ex.sets.length > MAX_SETS) return "bad sets";
    for (const set of ex.sets as unknown[]) {
      if (!isObject(set) || !onlyKeys(set, ["reps", "kg", "seconds"])) return "bad set";
      if (!isInt(set.reps, 0, MAX_REPS)) return "bad reps";
      if (set.kg !== undefined && !(typeof set.kg === "number" && Number.isFinite(set.kg) && set.kg >= 0 && set.kg <= MAX_KG)) return "bad weight";
      if (set.seconds !== undefined && !isInt(set.seconds, 1, MAX_SET_SECONDS)) return "bad hold";
      if (set.reps === 0 && set.seconds === undefined) return "empty set";
    }
  }
  return null;
}

const isNum = (v: unknown, min: number, max: number): v is number => typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;

function checkTest(body: Record<string, unknown>): string | null {
  if (!onlyKeys(body, ["section", "name", "unit", "better", "stat", "floor", "target", "exercise"])) return "unexpected field";
  if (!(SECTIONS as readonly unknown[]).includes(body.section)) return "bad section";
  if (!isTrimmed(body.name, MAX_TEST_NAME) || !body.name) return "bad name";
  if (!(UNITS as readonly unknown[]).includes(body.unit)) return "bad unit";
  if (body.better !== "higher" && body.better !== "lower") return "bad direction";
  if (!isStatOf(body.section as Section, body.stat)) return "bad stat";
  if (!isNum(body.floor, 0, MAX_RESULT_VALUE) || !isNum(body.target, 0, MAX_RESULT_VALUE)) return "bad scale";
  // The target must be the better end, or every result would score backwards.
  if (body.better === "higher" ? body.target <= body.floor : body.target >= body.floor) return "target must beat floor";
  if (body.exercise !== undefined && (body.section !== "workouts" || !isTrimmed(body.exercise, MAX_EXERCISE_NAME) || !body.exercise)) return "bad exercise";
  return null;
}

function checkMatch(body: Record<string, unknown>): string | null {
  if (!onlyKeys(body, ["at", "opponent", "scoreFor", "scoreAgainst", "minutes", "goals", "assists", "position", "rating", "note"])) return "unexpected field";
  if (!isTime(body.at)) return "bad time";
  if (!isTrimmed(body.opponent, MAX_OPPONENT)) return "bad opponent";
  if ((body.scoreFor === undefined) !== (body.scoreAgainst === undefined)) return "score needs both sides";
  if (body.scoreFor !== undefined && (!isInt(body.scoreFor, 0, MAX_MATCH_GOALS) || !isInt(body.scoreAgainst, 0, MAX_MATCH_GOALS))) return "bad score";
  if (!isInt(body.minutes, 0, MAX_MATCH_MIN)) return "bad minutes";
  if (!isInt(body.goals, 0, MAX_MATCH_GOALS) || !isInt(body.assists, 0, MAX_MATCH_GOALS)) return "bad goals";
  if (body.scoreFor !== undefined && (body.goals as number) > (body.scoreFor as number)) return "more goals than the team scored";
  if (body.position !== undefined && (!isTrimmed(body.position, MAX_POSITION) || !body.position)) return "bad position";
  if (body.rating !== undefined && !isInt(body.rating, 1, 10)) return "bad rating";
  if (body.note !== undefined && (!isTrimmed(body.note, MAX_NOTE) || !body.note)) return "bad note";
  return null;
}

function checkBoard(body: Record<string, unknown>): string | null {
  if (!onlyKeys(body, ["name", "pitch", "tokens"])) return "unexpected field";
  if (!isTrimmed(body.name, MAX_BOARD_NAME) || !body.name) return "bad name";
  if (body.pitch !== "half" && body.pitch !== "full") return "bad pitch";
  if (!Array.isArray(body.tokens) || body.tokens.length > MAX_TOKENS) return "bad tokens";
  for (const t of body.tokens as unknown[]) {
    if (!isObject(t) || !onlyKeys(t, ["side", "x", "y", "label"])) return "bad token";
    if (!(SIDES as readonly unknown[]).includes(t.side)) return "bad side";
    if (!isNum(t.x, 0, 1) || !isNum(t.y, 0, 1)) return "token off the pitch";
    if (t.label !== undefined && (!isTrimmed(t.label, MAX_TOKEN_LABEL) || !t.label)) return "bad label";
  }
  return null;
}

const isChapter = (v: unknown) => v === null || isInt(v, 1, MAX_CHAPTER);
const isRef = (v: unknown) => v === null || isId(v);

function checkSource(b: Record<string, unknown>): string | null {
  if (!onlyKeys(b, ["type", "title", "author", "url", "chapters", "folder"])) return "unexpected field";
  if (!(SOURCE_TYPES as readonly unknown[]).includes(b.type)) return "bad type";
  if (!isTrimmed(b.title, MAX_SOURCE_TITLE) || !b.title) return "bad title";
  if (!isTrimmed(b.author, MAX_SOURCE_AUTHOR)) return "bad author";
  if (typeof b.url !== "string" || (b.url !== "" && tidyUrl(b.url) !== b.url)) return "bad link";
  if (!isChapter(b.chapters)) return "bad chapter count";
  return isRef(b.folder) ? null : "bad folder";
}

function checkEntry(b: Record<string, unknown>): string | null {
  if (!onlyKeys(b, ["type", "title", "text", "source", "chapter", "credit", "folder", "section", "favourite"])) return "unexpected field";
  if (!(ENTRY_TYPES as readonly unknown[]).includes(b.type)) return "bad type";
  if (!isTrimmed(b.title, MAX_ENTRY_TITLE)) return "bad title";
  // Only a note's words may end in a space or new line: Dan may still be typing them.
  if (typeof b.text !== "string" || b.text.length > MAX_ENTRY_TEXT) return "bad text";
  if (!b.text.trim() && (!b.title || b.type === "quote")) return "nothing written";
  if (!isRef(b.source) || !isRef(b.folder) || !isRef(b.section)) return "bad link to another record";
  if (!isChapter(b.chapter)) return "bad chapter";
  if (!isTrimmed(b.credit, MAX_CREDIT)) return "bad credit";
  return typeof b.favourite === "boolean" ? null : "bad favourite";
}

export type Validation = { ok: true; record: EntRecord } | { ok: false; problem: string };

/** Checks the shape of a record from any source (this device, another device, the server). */
export function validateRecord(input: unknown): Validation {
  if (!isObject(input)) return { ok: false, problem: "not an object" };
  const { id, kind, ref, deviceId, createdAt, body } = input;
  if (!isId(id)) return { ok: false, problem: "bad id" };
  if (typeof kind !== "string" || !(RECORD_KINDS as readonly string[]).includes(kind)) return { ok: false, problem: "unknown kind" };
  if (!isId(ref)) return { ok: false, problem: "bad ref" };
  if (!isId(deviceId)) return { ok: false, problem: "bad deviceId" };
  if (!isTime(createdAt)) return { ok: false, problem: "bad createdAt" };
  if (!isObject(body)) return { ok: false, problem: "bad body" };

  switch (kind as RecordKind) {
    case "timer.event": {
      if (!TIMER_TYPES.has(body.type as string)) return { ok: false, problem: "bad timer event type" };
      if (!isTime(body.at)) return { ok: false, problem: "bad timer event time" };
      if (body.activityId !== undefined && !isId(body.activityId)) return { ok: false, problem: "bad activityId" };
      if (body.plannedMin !== undefined) {
        if (body.type !== "start") return { ok: false, problem: "only a start can carry a planned length" };
        if (!Number.isInteger(body.plannedMin) || (body.plannedMin as number) < 1 || (body.plannedMin as number) > 600) return { ok: false, problem: "bad planned length" };
      }
      if (Object.keys(body).some((k) => !["type", "at", "activityId", "plannedMin"].includes(k))) return { ok: false, problem: "unexpected field" };
      break;
    }
    case "timer.trim": {
      if (!isTime(body.end)) return { ok: false, problem: "bad trim end" };
      if (Object.keys(body).length !== 1) return { ok: false, problem: "unexpected field" };
      break;
    }
    case "timer.subject": {
      if (body.subject !== null && !(BLOCK_SUBJECTS as readonly unknown[]).includes(body.subject)) return { ok: false, problem: "unknown subject" };
      if (Object.keys(body).length !== 1) return { ok: false, problem: "unexpected field" };
      break;
    }
    case "paper.create":
    case "paper.edit": {
      const problem = checkPaper(body);
      if (problem) return { ok: false, problem };
      break;
    }
    case "attempt.create": {
      if (!onlyKeys(body, ["paperId", "condition", "satOn"])) return { ok: false, problem: "unexpected field" };
      if (!isId(body.paperId)) return { ok: false, problem: "bad paperId" };
      if (!CONDITIONS.has(body.condition as string)) return { ok: false, problem: "bad condition" };
      if (body.satOn !== null && !isDay(body.satOn)) return { ok: false, problem: "bad satOn" };
      break;
    }
    case "attempt.marks": {
      if (!onlyKeys(body, ["marks", "mistakes"])) return { ok: false, problem: "unexpected field" };
      if (!isObject(body.marks)) return { ok: false, problem: "bad marks" };
      const labels = Object.keys(body.marks);
      if (labels.length > 80) return { ok: false, problem: "bad marks" };
      for (const [label, v] of Object.entries(body.marks)) {
        if (!PART_LABEL.test(label)) return { ok: false, problem: "bad part label" };
        if (v !== "skip" && !(Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 40)) return { ok: false, problem: "bad mark" };
      }
      if (body.mistakes !== undefined) {
        if (!isObject(body.mistakes) || Object.keys(body.mistakes).length > 80) return { ok: false, problem: "bad mistakes" };
        for (const [label, v] of Object.entries(body.mistakes)) {
          if (!PART_LABEL.test(label) || (v !== null && !MISTAKES.has(v as string))) return { ok: false, problem: "bad mistake" };
        }
      }
      break;
    }
    case "activity.create":
    case "activity.edit": {
      if (!onlyKeys(body, ["name", "colour", "kind", "defaultMin"])) return { ok: false, problem: "unexpected field" };
      if (typeof body.name !== "string" || !body.name.trim() || body.name.length > MAX_ACTIVITY_NAME || body.name !== body.name.trim()) return { ok: false, problem: "bad name" };
      if (typeof body.colour !== "string" || !/^#[0-9a-f]{6}$/i.test(body.colour)) return { ok: false, problem: "bad colour" };
      if (!(ACTIVITY_KINDS as readonly unknown[]).includes(body.kind)) return { ok: false, problem: "bad kind" };
      if (!Number.isInteger(body.defaultMin) || (body.defaultMin as number) < 1 || (body.defaultMin as number) > 1440) return { ok: false, problem: "bad length" };
      break;
    }
    case "practice.create":
    case "practice.edit": {
      if (!onlyKeys(body, ["domain", "title", "minutes"])) return { ok: false, problem: "unexpected field" };
      if (!(PRACTICE_DOMAINS as readonly unknown[]).includes(body.domain)) return { ok: false, problem: "bad domain" };
      if (!isTrimmed(body.title, MAX_PRACTICE_TITLE) || !body.title) return { ok: false, problem: "bad title" };
      if (!Number.isInteger(body.minutes) || (body.minutes as number) < MIN_PRACTICE_MIN || (body.minutes as number) > MAX_PRACTICE_MIN) return { ok: false, problem: "bad length" };
      break;
    }
    case "quote.create": {
      if (!onlyKeys(body, ["text", "author"])) return { ok: false, problem: "unexpected field" };
      if (!isTrimmed(body.text, MAX_QUOTE_TEXT) || !body.text) return { ok: false, problem: "bad text" };
      if (!isTrimmed(body.author, MAX_QUOTE_AUTHOR)) return { ok: false, problem: "bad author" };
      break;
    }
    case "block.create":
    case "block.edit": {
      if (!onlyKeys(body, ["activityId", "subject", "start", "end", "title", "todoId"])) return { ok: false, problem: "unexpected field" };
      // Dan's own activities live in records too, so any well-formed ID will do.
      if (!isId(body.activityId)) return { ok: false, problem: "bad activityId" };
      if (body.subject !== null && !(BLOCK_SUBJECTS as readonly unknown[]).includes(body.subject)) return { ok: false, problem: "unknown subject" };
      if (!isTime(body.start) || !isTime(body.end)) return { ok: false, problem: "bad block time" };
      if ((body.end as number) <= (body.start as number) || (body.end as number) - (body.start as number) > MAX_BLOCK_MS) return { ok: false, problem: "bad block length" };
      if ((body.title === undefined) !== (body.todoId === undefined)) return { ok: false, problem: "a to-do block needs its title and to-do" };
      if (body.todoId !== undefined && (!isId(body.todoId) || !isTrimmed(body.title, MAX_TODO_TITLE) || !body.title)) return { ok: false, problem: "bad to-do block" };
      break;
    }
    case "todo.create":
    case "todo.edit": {
      if (!onlyKeys(body, ["title", "list", "on"])) return { ok: false, problem: "unexpected field" };
      if (!isTrimmed(body.title, MAX_TODO_TITLE) || !body.title) return { ok: false, problem: "bad title" };
      if (!(TODO_LISTS as readonly unknown[]).includes(body.list)) return { ok: false, problem: "bad list" };
      if (!isDay(body.on)) return { ok: false, problem: "bad day" };
      if (body.list === "week" && new Date(`${body.on}T12:00:00Z`).getUTCDay() !== 1) return { ok: false, problem: "bad week" };
      break;
    }
    case "plan.week": {
      const problem = planWeekProblem(body);
      if (problem) return { ok: false, problem };
      break;
    }
    case "plan.done": {
      if (!onlyKeys(body, ["item", "done"]) || !isPlanItemId(body.item) || typeof body.done !== "boolean") return { ok: false, problem: "bad tick" };
      break;
    }
    case "track.set": {
      const problem = trackProblem(body);
      if (problem) return { ok: false, problem };
      break;
    }
    case "skill.session":
    case "piece.set":
    case "game.set":
    case "puzzles.set":
    case "chess.goal":
    case "project.set":
    case "talk.set":
    case "talk.feedback":
    case "game.import":
    case "chess.account":
    case "notebook.section":
    case "notebook.page":
    case "skill.delete": {
      const problem = skillProblem(kind as keyof SkillBodies, body, isId);
      if (problem) return { ok: false, problem };
      break;
    }
    case "health.sleep":
    case "health.steps":
    case "health.pulse":
    case "sleep.log":
    case "sleep.delete": {
      const problem = healthProblem(kind as keyof HealthBodies, body, isTime, isDay);
      if (problem) return { ok: false, problem };
      break;
    }
    case "track.result": {
      if (!onlyKeys(body, ["step", "passed"])) return { ok: false, problem: "unexpected field" };
      if (!isInt(body.step, 0, MAX_STEPS - 1) || typeof body.passed !== "boolean") return { ok: false, problem: "bad result" };
      break;
    }
    case "template.day": {
      if (!onlyKeys(body, ["dow", "slots"])) return { ok: false, problem: "unexpected field" };
      if (!isInt(body.dow, 0, 6)) return { ok: false, problem: "bad day" };
      if (!Array.isArray(body.slots)) return { ok: false, problem: "bad slots" };
      for (const s of body.slots as unknown[]) {
        if (!isObject(s) || !onlyKeys(s, ["start", "end", "title", "activityId", "subject", "note"])) return { ok: false, problem: "bad slot" };
        if (s.activityId !== null && !isId(s.activityId)) return { ok: false, problem: "bad activityId" };
      }
      const problem = slotsProblem(body.slots as unknown as Slot[]);
      if (problem) return { ok: false, problem };
      break;
    }
    case "todo.tick": {
      if (!onlyKeys(body, ["done"]) || typeof body.done !== "boolean") return { ok: false, problem: "bad tick" };
      break;
    }
    case "revision.tick": {
      if (!onlyKeys(body, ["subject", "topic", "on"])) return { ok: false, problem: "unexpected field" };
      const spec = typeof body.subject === "string" ? subject(body.subject) : undefined;
      if (!spec) return { ok: false, problem: "unknown subject" };
      if (typeof body.topic !== "string" || !spec.topics.some((t) => t[0] === body.topic)) return { ok: false, problem: "unknown topic" };
      if (!isDay(body.on)) return { ok: false, problem: "bad day" };
      break;
    }
    case "redo.done": {
      if (!onlyKeys(body, ["attemptId", "part", "result", "on"])) return { ok: false, problem: "unexpected field" };
      if (!isId(body.attemptId)) return { ok: false, problem: "bad attemptId" };
      if (typeof body.part !== "string" || !PART_LABEL.test(body.part)) return { ok: false, problem: "bad part label" };
      if (body.result !== "right" && body.result !== "wrong" && body.result !== "drop") return { ok: false, problem: "bad result" };
      if (!isDay(body.on)) return { ok: false, problem: "bad day" };
      break;
    }
    case "exam.set": {
      if (!onlyKeys(body, ["subject", "component", "day", "session"])) return { ok: false, problem: "unexpected field" };
      const spec = typeof body.subject === "string" ? subject(body.subject) : undefined;
      if (!spec || typeof body.component !== "string" || !spec.components[body.component]) return { ok: false, problem: "unknown paper" };
      if (body.day !== null && !isDay(body.day)) return { ok: false, problem: "bad day" };
      if (body.session !== "AM" && body.session !== "PM") return { ok: false, problem: "bad session" };
      break;
    }
    case "quest.accept": {
      if (!onlyKeys(body, ["week", "kind", "target", "topic"])) return { ok: false, problem: "unexpected field" };
      if (!isDay(body.week) || new Date(`${body.week}T12:00:00Z`).getUTCDay() !== 1) return { ok: false, problem: "bad week" };
      if (!(QUEST_KINDS as readonly unknown[]).includes(body.kind)) return { ok: false, problem: "unknown quest" };
      if (!Number.isInteger(body.target) || (body.target as number) < 1 || (body.target as number) > MAX_QUEST_TARGET) return { ok: false, problem: "bad target" };
      if (body.kind === "weakspot") {
        const t = body.topic;
        if (!isObject(t) || !onlyKeys(t, ["subject", "code"])) return { ok: false, problem: "bad topic" };
        const spec = typeof t.subject === "string" ? subject(t.subject) : undefined;
        if (!spec || !spec.topics.some((x) => x[0] === t.code)) return { ok: false, problem: "unknown topic" };
      } else if (body.topic !== undefined) return { ok: false, problem: "unexpected field" };
      break;
    }
    case "title.wear": {
      if (!onlyKeys(body, ["titleId"])) return { ok: false, problem: "unexpected field" };
      if (body.titleId !== null && !(typeof body.titleId === "string" && /^[A-Za-z0-9:._-]{1,80}$/.test(body.titleId))) return { ok: false, problem: "bad title" };
      break;
    }
    case "routine.set": {
      if (!onlyKeys(body, ["kind", "moves"])) return { ok: false, problem: "unexpected field" };
      if (!(STRETCH_KINDS as readonly unknown[]).includes(body.kind)) return { ok: false, problem: "bad routine" };
      if (!Array.isArray(body.moves) || body.moves.length < 1 || body.moves.length > MAX_MOVES) return { ok: false, problem: "bad moves" };
      for (const m of body.moves as unknown[]) {
        if (!isObject(m) || !onlyKeys(m, ["name", "seconds"])) return { ok: false, problem: "bad move" };
        if (!isTrimmed(m.name, MAX_MOVE_NAME) || !m.name) return { ok: false, problem: "bad move name" };
        if (!isInt(m.seconds, MOVE_SECONDS.min, MOVE_SECONDS.max)) return { ok: false, problem: "bad move length" };
      }
      break;
    }
    case "stretch.done": {
      if (!onlyKeys(body, ["kind", "at"])) return { ok: false, problem: "unexpected field" };
      if (!(STRETCH_KINDS as readonly unknown[]).includes(body.kind)) return { ok: false, problem: "bad routine" };
      if (!isTime(body.at)) return { ok: false, problem: "bad time" };
      break;
    }
    case "workout.create":
    case "workout.edit": {
      const problem = checkWorkout(body);
      if (problem) return { ok: false, problem };
      break;
    }
    case "sporttest.set": {
      const problem = checkTest(body);
      if (problem) return { ok: false, problem };
      break;
    }
    case "result.create":
    case "result.edit": {
      if (!onlyKeys(body, ["testId", "at", "value", "note"])) return { ok: false, problem: "unexpected field" };
      if (!isId(body.testId)) return { ok: false, problem: "bad testId" };
      if (!isTime(body.at)) return { ok: false, problem: "bad time" };
      if (!isNum(body.value, 0, MAX_RESULT_VALUE)) return { ok: false, problem: "bad value" };
      if (body.note !== undefined && (!isTrimmed(body.note, MAX_NOTE) || !body.note)) return { ok: false, problem: "bad note" };
      break;
    }
    case "match.create":
    case "match.edit": {
      const problem = checkMatch(body);
      if (problem) return { ok: false, problem };
      break;
    }
    case "board.set": {
      const problem = checkBoard(body);
      if (problem) return { ok: false, problem };
      break;
    }
    case "recovery.create":
    case "recovery.edit": {
      if (!onlyKeys(body, ["on", "soreness", "energy", "note"])) return { ok: false, problem: "unexpected field" };
      if (!isDay(body.on)) return { ok: false, problem: "bad day" };
      if (body.soreness !== undefined && !isInt(body.soreness, 1, 5)) return { ok: false, problem: "bad soreness" };
      if (body.energy !== undefined && !isInt(body.energy, 1, 5)) return { ok: false, problem: "bad energy" };
      if (!isTrimmed(body.note, MAX_RECOVERY_NOTE)) return { ok: false, problem: "bad note" };
      if (!body.note && body.soreness === undefined && body.energy === undefined) return { ok: false, problem: "empty entry" };
      break;
    }
    case "source.set":
    case "entry.set": {
      const problem = kind === "source.set" ? checkSource(body) : checkEntry(body);
      if (problem) return { ok: false, problem };
      break;
    }
    case "source.place": {
      if (!onlyKeys(body, ["chapter", "done"]) || !isChapter(body.chapter) || typeof body.done !== "boolean") return { ok: false, problem: "bad place" };
      break;
    }
    case "reading.set": {
      if (!onlyKeys(body, ["source", "chapter"]) || !isId(body.source) || !isChapter(body.chapter)) return { ok: false, problem: "bad reading" };
      break;
    }
    case "folder.set":
    case "section.set": {
      if (!onlyKeys(body, kind === "folder.set" ? ["name"] : ["name", "emoji"])) return { ok: false, problem: "unexpected field" };
      if (!isTrimmed(body.name, MAX_SHELF_NAME) || !body.name) return { ok: false, problem: "bad name" };
      if (kind === "section.set" && !isTrimmed(body.emoji, MAX_EMOJI)) return { ok: false, problem: "bad emoji" };
      break;
    }
    case "source.delete":
    case "entry.delete":
    case "folder.delete":
    case "section.delete":
    case "sport.delete":
    case "athlete.delete":
    case "quest.drop":
    case "revision.delete":
    case "redo.delete":
    case "timer.confirm":
    case "timer.discard":
    case "block.delete":
    case "todo.delete":
    case "activity.delete":
    case "practice.delete":
    case "quote.delete":
    case "paper.delete":
    case "attempt.delete": {
      if (Object.keys(body).length !== 0) return { ok: false, problem: "unexpected field" };
      break;
    }
  }
  return { ok: true, record: input as unknown as EntRecord };
}
