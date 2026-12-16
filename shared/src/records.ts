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

/** What each kind of record carries. */
export interface RecordBodies {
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

export const RECORD_KINDS: readonly RecordKind[] = ["timer.event", "timer.trim", "timer.confirm", "timer.discard"];

const TIMER_TYPES = new Set(["start", "pause", "resume", "finish"]);
/** Reject times outside 2020–2100: catches seconds-vs-milliseconds mistakes. */
const isTime = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v) && v > 1_577_836_800_000 && v < 4_102_444_800_000;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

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
    case "timer.confirm":
    case "timer.discard": {
      if (Object.keys(body).length !== 0) return { ok: false, problem: "unexpected field" };
      break;
    }
  }
  return { ok: true, record: input as unknown as EntRecord };
}
