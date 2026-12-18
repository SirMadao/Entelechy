/**
 * The facts titles, quests and achievements are worked out from (D-054).
 * Built once from the same records as XP, so every number can be traced back
 * to a session, paper or block, and deleting one takes back what it earned
 * (D-029, D-050).
 */
import { athleteGains } from "../athlete";
import { attemptTotal, type AttemptView, type PaperView } from "../academy/papers";
import { addDays, londonInstant } from "../chronos";
import { dayKey } from "../day";
import { PRACTICE_ACTIVITY } from "../practice";
import { creditedSpans, LONG_SESSION_MS, startedAt } from "../timer";
import { xpLedger, type XpBlock, type XpGain, type XpSession } from "../xp";

/** A session as progression sees it: an XP session with its activity. */
export interface ProgSession extends XpSession {
  activityId?: string | null;
}

/** A piece of credited focus (overlaps already counted once). */
export interface FocusPiece { sessionId: string; activityId: string | null; from: number; to: number }

export interface SessionFact {
  id: string;
  activityId: string | null;
  start: number;
  /** End of its last credited focus. */
  end: number;
  creditedMs: number;
  /** Paused at least once. */
  paused: boolean;
  confirmed: boolean;
  live: boolean;
}

/** A paper attempt that was fully logged: every part has a mark (D-033). */
export interface LoggedPaper {
  attemptId: string;
  paperId: string;
  subject: string;
  component: string;
  condition: AttemptView["condition"];
  /** When the last missing mark went in. */
  at: number;
  scored: number;
  paperMarks: number;
  share: number;
}

/**
 * A workout or stretch logged in Athlete (`athleteEvents` in shared/src/athlete.ts),
 * or a football match or test result (`sportEvents` in shared/src/sport.ts, D-057).
 * Null instead of a list means Athlete is left out, so its quests are not offered.
 */
export interface AthleteEvent { id: string; kind: "workout" | "morning" | "night" | "match" | "test"; at: number }

export interface Facts {
  now: number;
  sessions: SessionFact[];
  /** Credited focus, oldest first. */
  pieces: FocusPiece[];
  papers: PaperView[];
  attempts: AttemptView[];
  /** Fully logged attempts, oldest first. */
  logged: LoggedPaper[];
  blocks: XpBlock[];
  /** XP before quests: focus, papers, plans kept and Athlete (D-055). */
  baseLedger: XpGain[];
  /** Athlete's workouts and stretches, oldest first; null while Athlete does not exist. */
  athlete: AthleteEvent[] | null;
}

export const CHESS_ACTIVITY = PRACTICE_ACTIVITY.chess;
export const PIANO_ACTIVITY = PRACTICE_ACTIVITY.piano;

const byIdOrder = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** When an attempt first had a mark for every part of `paper`, or null. Falls back to `marksAt` without a log. */
export function loggedAt(paper: PaperView, attempt: AttemptView): number | null {
  if (!attemptTotal(paper, attempt).fullyLogged) return null;
  if (!attempt.marksLog?.length) return attempt.marksAt ?? attempt.createdAt;
  const merged: Record<string, number | "skip"> = {};
  for (const entry of attempt.marksLog) {
    Object.assign(merged, entry.marks);
    if (paper.parts.every((p) => typeof merged[p.label] === "number")) return entry.at;
  }
  return attempt.marksAt ?? attempt.createdAt;
}

/** When a part first had a mark entered (numeric), from the log; `marksAt` without one. */
export function markedAt(attempt: AttemptView, label: string): number | null {
  if (typeof attempt.marks[label] !== "number") return null;
  for (const entry of attempt.marksLog ?? []) if (typeof entry.marks[label] === "number") return entry.at;
  return attempt.marksAt ?? attempt.createdAt;
}

export function buildFacts(input: {
  sessions: readonly ProgSession[];
  papers: readonly PaperView[];
  attempts: readonly AttemptView[];
  blocks: readonly XpBlock[];
  athlete?: readonly AthleteEvent[] | null;
  now: number;
}): Facts {
  const credited = creditedSpans(input.sessions);
  const sessions: SessionFact[] = [];
  const pieces: FocusPiece[] = [];
  for (const s of input.sessions) {
    const spans = credited.get(s.id) ?? [];
    const ms = spans.reduce((sum, sp) => sum + (sp.to - sp.from), 0);
    // Same rule as XP: a finished session over 3 hours counts once Dan confirms or trims it (D-023).
    if (ms > LONG_SESSION_MS && !s.confirmed && !s.live) continue;
    if (ms <= 0) continue;
    const activityId = s.activityId ?? null;
    sessions.push({
      id: s.id, activityId, start: startedAt(s.events), end: spans[spans.length - 1]!.to, creditedMs: ms,
      paused: s.events.some((e) => e.type === "pause"), confirmed: s.confirmed, live: !!s.live,
    });
    for (const sp of spans) pieces.push({ sessionId: s.id, activityId, from: sp.from, to: sp.to });
  }
  sessions.sort((a, b) => a.end - b.end || byIdOrder(a.id, b.id));
  pieces.sort((a, b) => a.to - b.to || a.from - b.from);

  const papers = input.papers.filter((p) => !p.deleted);
  const paperById = new Map(papers.map((p) => [p.id, p]));
  const attempts = input.attempts.filter((a) => !a.deleted && paperById.has(a.paperId));
  const logged: LoggedPaper[] = [];
  for (const a of attempts) {
    const paper = paperById.get(a.paperId)!;
    const at = loggedAt(paper, a);
    if (at === null) continue;
    const t = attemptTotal(paper, a);
    logged.push({
      attemptId: a.id, paperId: a.paperId, subject: paper.subject, component: paper.component, condition: a.condition,
      at, scored: t.scored, paperMarks: t.paperMarks, share: t.paperMarks ? t.scored / t.paperMarks : 0,
    });
  }
  logged.sort((a, b) => a.at - b.at || byIdOrder(a.attemptId, b.attemptId));

  const athlete = input.athlete ? [...input.athlete].sort((a, b) => a.at - b.at || byIdOrder(a.id, b.id)) : null;
  const baseLedger = xpLedger(input.sessions, new Map(input.papers.map((p) => [p.id, p])), input.attempts, input.blocks, athleteGains(athlete));
  return { now: input.now, sessions, pieces, papers, attempts, logged, blocks: [...input.blocks], baseLedger, athlete };
}

/* ---------- small helpers shared by the rules ---------- */

/** Monday of the London week holding `day`. */
export function mondayOf(day: string): string {
  const dow = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(day, -dow);
}
export const weekOf = (at: number) => mondayOf(dayKey(at));
export const weekStart = (monday: string) => londonInstant(monday, 0);
export const weekEnd = (monday: string) => londonInstant(addDays(monday, 7), 0);

/** Pieces cut at London midnight, so each lies inside one day. */
export function piecesByDay(pieces: readonly FocusPiece[]): (FocusPiece & { day: string })[] {
  const out: (FocusPiece & { day: string })[] = [];
  for (const p of pieces) {
    let from = p.from;
    while (from < p.to) {
      const day = dayKey(from);
      const to = Math.min(p.to, londonInstant(addDays(day, 1), 0));
      out.push({ ...p, from, to, day });
      from = to;
    }
  }
  return out.sort((a, b) => a.to - b.to || a.from - b.from);
}

/** Pieces clipped to [from, to). */
export function clip(pieces: readonly FocusPiece[], from: number, to: number): FocusPiece[] {
  return pieces
    .filter((p) => p.to > from && p.from < to)
    .map((p) => ({ ...p, from: Math.max(p.from, from), to: Math.min(p.to, to) }));
}

/**
 * When a running total of dated amounts first reaches `need`, or null.
 * `amounts` must be oldest first.
 */
export function reachedAt(amounts: readonly { at: number; amount: number }[], need: number): number | null {
  let sum = 0;
  for (const a of amounts) {
    sum += a.amount;
    if (sum >= need - 1e-9) return a.at;
  }
  return null;
}

export const total = (amounts: readonly { amount: number }[]) => amounts.reduce((s, a) => s + a.amount, 0);

/** Focus minutes as dated amounts (each piece dated at its end). */
export const minutes = (pieces: readonly FocusPiece[]) => pieces.map((p) => ({ at: p.to, amount: (p.to - p.from) / 60_000 }));

/** Athlete events of one kind as dated amounts: every workout or match counts; a stretch or test day counts once a day. */
export function athleteAmounts(events: readonly AthleteEvent[] | null, kind: AthleteEvent["kind"], from = -Infinity, to = Infinity): { at: number; amount: number }[] {
  const days = new Set<string>();
  const out: { at: number; amount: number }[] = [];
  for (const e of events ?? []) {
    if (e.kind !== kind || e.at < from || e.at >= to) continue;
    if (kind !== "workout" && kind !== "match") {
      const day = dayKey(e.at);
      if (days.has(day)) continue;
      days.add(day);
    }
    out.push({ at: e.at, amount: 1 });
  }
  return out;
}
