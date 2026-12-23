/**
 * Basic XP (R6a, 1.0). XP is always worked out from records, never stored (D-050).
 *
 * Decided: 1 XP per whole focused minute with no daily cap (D-023); a session
 * over 3 hours earns nothing until Dan confirms or trims it (D-023); time two
 * devices recorded at once counts once (creditedSpans).
 * D-053 (Dan, 16 Dec 2026): Euly's level curve; +50 XP per fully logged
 * paper; +10 XP when focus fills a planned Chronos block ("plan kept").
 */
import { creditedSpans, focusMs, focusSpans, LONG_SESSION_MS, sessionState, type Credited, type CountedSession } from "./timer";

export interface XpSession extends CountedSession {
  /** Dan confirmed or trimmed a session over 3 hours. */
  confirmed: boolean;
  /** Still running: counted as if finished now (`liveSession`). */
  live?: boolean;
}

/** XP to go from `level` to the next one: round(120 × level^1.35). */
export const levelCost = (level: number) => Math.round(120 * level ** 1.35);

export interface Level {
  level: number;
  /** XP earned inside this level. */
  into: number;
  /** XP this level costs in all. */
  cost: number;
  total: number;
}

export function levelFor(total: number): Level {
  if (!Number.isFinite(total) || total < 0) throw new Error("XP must be a non-negative number");
  let level = 1;
  let left = Math.floor(total);
  while (left >= levelCost(level)) { left -= levelCost(level); level++; }
  return { level, into: left, cost: levelCost(level), total: Math.floor(total) };
}

/**
 * Focus XP per session: whole credited minutes, or 0 for an unconfirmed session
 * over 3 hours. A `live` session (still running, see `liveSession`) counts up to
 * 3 hours, so the level moves while Dan works and never drops mid-session; the
 * check happens once it is finished.
 */
export function focusXp(sessions: readonly XpSession[], credited: Credited = creditedSpans(sessions)): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of sessions) {
    const ms = (credited.get(s.id) ?? []).reduce((sum, sp) => sum + (sp.to - sp.from), 0);
    const held = ms > LONG_SESSION_MS && !s.confirmed;
    out.set(s.id, Math.floor((held ? (s.live ? LONG_SESSION_MS : 0) : ms) / 60_000));
  }
  return out;
}

export const totalXp = (sessions: readonly XpSession[]) => [...focusXp(sessions).values()].reduce((a, b) => a + b, 0);

/**
 * A running or paused session as if it finished at `now`, so its minutes count
 * while it is still going. Returns null for a session that is already finished.
 */
export function liveSession<T extends XpSession>(s: T, now: number): T | null {
  const state = sessionState(s.events);
  if (state === "finished") return null;
  const last = s.events[s.events.length - 1]!;
  return { ...s, live: true, events: [...s.events, { type: "finish", at: Math.max(now, last.at) }] };
}

/** XP a finished session over 3 hours is waiting on: earned once Dan confirms or trims it (D-023). */
export function heldXp(sessions: readonly XpSession[]): number {
  // Credited time is never more than the time on the clock, so most of the time there is nothing to split.
  if (!sessions.some((s) => !s.confirmed && !s.live && focusMs(s.events, undefined, s.trimEnd) > LONG_SESSION_MS)) return 0;
  const credited = creditedSpans(sessions);
  let held = 0;
  for (const s of sessions) {
    if (s.confirmed || s.live) continue;
    const ms = (credited.get(s.id) ?? []).reduce((sum, sp) => sum + (sp.to - sp.from), 0);
    if (ms > LONG_SESSION_MS) held += Math.floor(ms / 60_000);
  }
  return held;
}

export const PAPER_XP = 50;
export const PLAN_KEPT_XP = 10;
/** Share of a block's time that must be focused for "plan kept". */
export const PLAN_KEPT_SHARE = 0.8;

/** A paper attempt as the award sees it: marks entered per part. */
export interface XpAttempt {
  id: string;
  deleted: boolean;
  marks: Readonly<Record<string, number | "skip">>;
  /** When the attempt was logged, and when its marks last changed (the paper award is dated by the later). */
  createdAt?: number;
  marksAt?: number | null;
}
export interface XpPaper { deleted: boolean; parts: readonly { label: string }[] }

/** A whole paper logged: every part has a mark (skipped parts make it not whole, D-033). Deleting reverses it (D-029). */
export function paperLogged(paper: XpPaper | undefined, attempt: XpAttempt): boolean {
  return !!paper && !paper.deleted && !attempt.deleted && paper.parts.length > 0
    && paper.parts.every((p) => typeof attempt.marks[p.label] === "number");
}

export interface XpBlock {
  id: string; start: number; end: number; deleted?: boolean;
  /** When the block's times were last set. Left out, the block counts as planned in time. */
  plannedAt?: number;
}

/** A block still counts as planned if its times were set up to this long after it began (dropping a block in as you start). */
export const PLAN_GRACE_MS = 15 * 60_000;

/**
 * Blocks that credited focus filled to at least 80% of their length (D-053).
 * Only real plans count (review 006, S7): a block drawn or moved more than 15
 * minutes after it began earns nothing, and where kept blocks overlap only the
 * earliest counts, so one session cannot fill several stacked blocks.
 */
export function plansKept(sessions: readonly XpSession[], blocks: readonly XpBlock[]): string[] {
  return keptPlans(creditedInOrder(creditedSpans(sessions)), blocks).map((k) => k.id);
}

type Span = { from: number; to: number };

/** All credited focus, oldest first. The spans never overlap, so their ends are in order too. */
const creditedInOrder = (credited: Credited): Span[] =>
  [...credited.values()].flat().sort((a, b) => a.from - b.from);

/** The spans that touch [start, end), found by bisection: a year holds over a thousand of each. */
function spansWithin(spans: readonly Span[], start: number, end: number): readonly Span[] {
  let lo = 0;
  let hi = spans.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (spans[mid]!.to <= start) lo = mid + 1; else hi = mid;
  }
  let stop = lo;
  while (stop < spans.length && spans[stop]!.from < end) stop++;
  return spans.slice(lo, stop);
}

/** The kept blocks, each dated when the last focus inside it ended: its end, or earlier if Dan stopped early. */
function keptPlans(spans: readonly Span[], blocks: readonly XpBlock[]): { id: string; at: number }[] {
  const kept = blocks.filter((b) => {
    if (b.deleted || b.end <= b.start) return false;
    if (b.plannedAt !== undefined && b.plannedAt > b.start + PLAN_GRACE_MS) return false;
    const covered = spansWithin(spans, b.start, b.end).reduce((sum, sp) => sum + Math.max(0, Math.min(sp.to, b.end) - Math.max(sp.from, b.start)), 0);
    return covered >= PLAN_KEPT_SHARE * (b.end - b.start);
  }).sort((a, b) => a.start - b.start || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const out: XpBlock[] = [];
  // In start order and never overlapping, so only the last one kept can clash.
  for (const b of kept) if (!out.length || out[out.length - 1]!.end <= b.start) out.push(b);
  return out.map((b) => ({ id: b.id, at: Math.min(b.end, spansWithin(spans, b.start, b.end).at(-1)!.to) }));
}

/** "quest": a finished weekly quest or a week's full sweep (D-054). "athlete": a stretch or workout (D-055). "todo": a ticked to-do (D-065). */
export type XpSource = "focus" | "paper" | "plan" | "quest" | "athlete" | "todo";

/** One XP gain, dated so the app can say what was earned today and when a level was reached. */
export interface XpGain { at: number; source: XpSource; ref: string; xp: number }

/**
 * Every XP gain, oldest first. Worked out afresh from records each time, so a
 * deleted paper, session or block simply drops out (D-029, D-050).
 * Focus is dated when the session ended (or was trimmed); a paper when its
 * marks were last entered, so an old paper logged today earns today (D-019);
 * a kept plan when the last focus inside the block ended.
 */
export function xpLedger(sessions: readonly XpSession[], papers: ReadonlyMap<string, XpPaper>, attempts: readonly (XpAttempt & { paperId: string })[], blocks: readonly XpBlock[], extra: readonly XpGain[] = [], credited: Credited = creditedSpans(sessions)): XpGain[] {
  const gains: XpGain[] = [...extra];
  const focus = focusXp(sessions, credited);
  for (const s of sessions) {
    const xp = focus.get(s.id) ?? 0;
    if (xp <= 0) continue;
    const spans = focusSpans(s.events, undefined, s.trimEnd);
    const end = spans.length ? spans[spans.length - 1]!.to : s.events[s.events.length - 1]!.at;
    gains.push({ at: end, source: "focus", ref: s.id, xp });
  }
  for (const a of attempts) {
    if (paperLogged(papers.get(a.paperId), a)) gains.push({ at: a.marksAt ?? a.createdAt ?? 0, source: "paper", ref: a.id, xp: PAPER_XP });
  }
  for (const k of keptPlans(creditedInOrder(credited), blocks)) gains.push({ at: k.at, source: "plan", ref: k.id, xp: PLAN_KEPT_XP });
  return gains.sort((x, y) => x.at - y.at || (x.ref < y.ref ? -1 : x.ref > y.ref ? 1 : 0));
}

/** XP gained in [from, to) and the levels either side, for "+85 XP today" and a level-up moment. */
export interface XpWindow { gained: number; levelBefore: number; levelAfter: number }

export function xpBetween(ledger: readonly XpGain[], from: number, to = Infinity): XpWindow {
  let before = 0;
  let gained = 0;
  for (const g of ledger) {
    if (g.at < from) before += g.xp;
    else if (g.at < to) gained += g.xp;
  }
  return { gained, levelBefore: levelFor(before).level, levelAfter: levelFor(before + gained).level };
}

export interface XpTotals { focus: number; papers: number; plans: number; quests: number; athlete: number; todos: number; total: number; held: number }

/** `extra`: quest gains (`questGains`), Athlete gains (`athleteGains`) and to-do gains (`todoGains`), worked out from the same records. */
export function xpTotals(sessions: readonly XpSession[], papers: ReadonlyMap<string, XpPaper>, attempts: readonly (XpAttempt & { paperId: string })[], blocks: readonly XpBlock[], extra: readonly XpGain[] = []): XpTotals {
  return ledgerTotals(xpLedger(sessions, papers, attempts, blocks, extra), heldXp(sessions));
}

/** The totals of a ledger already worked out (`progression().ledger`). `held` is `heldXp` of its sessions: it is not in the ledger, as it isn't earned yet. */
export function ledgerTotals(ledger: readonly XpGain[], held: number): XpTotals {
  const sums: Record<XpSource, number> = { focus: 0, paper: 0, plan: 0, quest: 0, athlete: 0, todo: 0 };
  let total = 0;
  for (const g of ledger) { sums[g.source] += g.xp; total += g.xp; }
  return { focus: sums.focus, papers: sums.paper, plans: sums.plan, quests: sums.quest, athlete: sums.athlete, todos: sums.todo, total, held };
}
