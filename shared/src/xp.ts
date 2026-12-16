/**
 * Basic XP (R6a, 1.0). XP is always worked out from records, never stored (D-050).
 *
 * Decided: 1 XP per whole focused minute with no daily cap (D-023); a session
 * over 3 hours earns nothing until Dan confirms or trims it (D-023); time two
 * devices recorded at once counts once (creditedSpans).
 * D-053 (Dan, 16 Dec 2026): Euly's level curve; +50 XP per fully logged
 * paper; +10 XP when focus fills a planned Chronos block ("plan kept").
 */
import { creditedSpans, LONG_SESSION_MS, type CountedSession } from "./timer";

export interface XpSession extends CountedSession {
  /** Dan confirmed or trimmed a session over 3 hours. */
  confirmed: boolean;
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

/** Focus XP per session: whole credited minutes, or 0 for an unconfirmed session over 3 hours. */
export function focusXp(sessions: readonly XpSession[]): Map<string, number> {
  const credited = creditedSpans(sessions);
  const out = new Map<string, number>();
  for (const s of sessions) {
    const ms = (credited.get(s.id) ?? []).reduce((sum, sp) => sum + (sp.to - sp.from), 0);
    out.set(s.id, ms > LONG_SESSION_MS && !s.confirmed ? 0 : Math.floor(ms / 60_000));
  }
  return out;
}

export const totalXp = (sessions: readonly XpSession[]) => [...focusXp(sessions).values()].reduce((a, b) => a + b, 0);

export const PAPER_XP = 50;
export const PLAN_KEPT_XP = 10;
/** Share of a block's time that must be focused for "plan kept". */
export const PLAN_KEPT_SHARE = 0.8;

/** A paper attempt as the award sees it: marks entered per part. */
export interface XpAttempt { id: string; deleted: boolean; marks: Readonly<Record<string, number | "skip">> }
export interface XpPaper { deleted: boolean; parts: readonly { label: string }[] }

/** A whole paper logged: every part has a mark (skipped parts make it not whole, D-033). Deleting reverses it (D-029). */
export function paperLogged(paper: XpPaper | undefined, attempt: XpAttempt): boolean {
  return !!paper && !paper.deleted && !attempt.deleted && paper.parts.length > 0
    && paper.parts.every((p) => typeof attempt.marks[p.label] === "number");
}

export interface XpBlock { id: string; start: number; end: number; deleted?: boolean }

/** Blocks that credited focus filled to at least 80% of their length. */
export function plansKept(sessions: readonly XpSession[], blocks: readonly XpBlock[]): string[] {
  const spans = [...creditedSpans(sessions).values()].flat();
  return blocks.filter((b) => {
    if (b.deleted || b.end <= b.start) return false;
    const covered = spans.reduce((sum, sp) => sum + Math.max(0, Math.min(sp.to, b.end) - Math.max(sp.from, b.start)), 0);
    return covered >= PLAN_KEPT_SHARE * (b.end - b.start);
  }).map((b) => b.id);
}

export interface XpTotals { focus: number; papers: number; plans: number; total: number }

export function xpTotals(sessions: readonly XpSession[], papers: ReadonlyMap<string, XpPaper>, attempts: readonly (XpAttempt & { paperId: string })[], blocks: readonly XpBlock[]): XpTotals {
  const focus = totalXp(sessions);
  const paperXp = attempts.filter((a) => paperLogged(papers.get(a.paperId), a)).length * PAPER_XP;
  const plans = plansKept(sessions, blocks).length * PLAN_KEPT_XP;
  return { focus, papers: paperXp, plans, total: focus + paperXp + plans };
}
