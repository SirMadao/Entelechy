/**
 * Things the app noticed that Dan should know about (review 006, M3): records
 * the server refused, records this version cannot read yet, focus sessions
 * whose events do not fit together, and sessions on two devices that overlap.
 * Each would otherwise lose focus time, XP or data without a word.
 */
import { overlapMs } from "../../../shared/src/timer";
import { clearRejected, heldRecords, rejectedRecords } from "../sync/client";
import type { EntelechyDb } from "./db";
import { brokenSessionStart, discardSession, loadSessions, type SessionView } from "./timer";
import { getMeta, setMeta } from "./write";

/** Overlaps shorter than this are left alone: a minute is not worth a question. */
export const OVERLAP_MIN_MS = 60_000;
const KEPT_BOTH = "attention.keptBoth";
/** When this device last saved an export file (review 006, S1: the weekly export on the PC). */
export const LAST_EXPORT = "export.lastAt";
export const EXPORT_EVERY_MS = 7 * 86_400_000;

export interface Overlap { a: SessionView; b: SessionView; ms: number }

export interface Attention {
  rejected: { id: string; problem: string }[];
  held: number;
  broken: { id: string; startedAt: number | null }[];
  overlaps: Overlap[];
  /** When this device last exported, or null for never. Only the PC is asked to export weekly; the screen decides. */
  lastExport: number | null;
  count: number;
}

const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

/** Finished sessions from different devices whose focus overlaps by a minute or more, and that Dan hasn't settled. */
export function findOverlaps(sessions: readonly SessionView[], keptBoth: ReadonlySet<string> = new Set()): Overlap[] {
  const startOf = (s: SessionView) => s.events[0]!.at;
  const endOf = (s: SessionView) => s.events[s.events.length - 1]!.at;
  const done = sessions.filter((s) => s.state === "finished" && !s.discarded).sort((a, b) => startOf(a) - startOf(b));
  const out: Overlap[] = [];
  for (let i = 0; i < done.length; i++) {
    for (let j = i + 1; j < done.length; j++) {
      const a = done[i]!;
      const b = done[j]!;
      // Sorted by start, so nothing further on can overlap: this runs on every sync, over every session ever.
      if (startOf(b) >= endOf(a)) break;
      if (a.deviceId === b.deviceId || keptBoth.has(pairKey(a.id, b.id))) continue;
      const ms = overlapMs(a, b);
      if (ms >= OVERLAP_MIN_MS) out.push({ a, b, ms });
    }
  }
  return out;
}

export async function loadAttention(db: EntelechyDb): Promise<Attention> {
  const [{ sessions, broken }, rejected, held, kept, lastExport] = await Promise.all([
    loadSessions(db), rejectedRecords(db), heldRecords(db), getMeta<string[]>(db, KEPT_BOTH), getMeta<number>(db, LAST_EXPORT),
  ]);
  const brokenList = await Promise.all(broken.map(async (id) => ({ id, startedAt: await brokenSessionStart(db, id) })));
  const overlaps = findOverlaps(sessions, new Set(kept ?? []));
  const r = rejected ?? [];
  return {
    rejected: r, held, broken: brokenList, overlaps, lastExport: lastExport ?? null,
    count: (r.length ? 1 : 0) + (held ? 1 : 0) + brokenList.length + overlaps.length,
  };
}

/** Keep one of two overlapping sessions: the other is left out of every total. */
export const keepSession = (db: EntelechyDb, drop: string) => discardSession(db, drop);

/** Keep both: the overlap stays counted once (creditedSpans) and the question is not asked again on this device. */
export async function keepBoth(db: EntelechyDb, a: string, b: string): Promise<void> {
  const kept = (await getMeta<string[]>(db, KEPT_BOTH)) ?? [];
  await setMeta(db, KEPT_BOTH, [...kept, pairKey(a, b)]);
}

/** A broken session is already left out; discarding it records that Dan has seen it. */
export const acknowledgeBroken = (db: EntelechyDb, id: string) => discardSession(db, id);

export const dismissRejected = clearRejected;

/** True when this device should export again: never, or over a week ago. */
export const exportDue = (a: Pick<Attention, "lastExport">, now: number) => a.lastExport === null || now - a.lastExport > EXPORT_EVERY_MS;
export const markExported = (db: EntelechyDb, at = Date.now()) => setMeta(db, LAST_EXPORT, at);
