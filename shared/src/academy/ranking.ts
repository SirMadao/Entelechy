/**
 * The weak-topic ranking (R9 "The ranking", approved provisionally as D-041).
 * Ported from the R9 prototype, which checked the worked examples in R9.
 *
 * Order: marks at stake = adjusted share of marks lost × marks the topic is
 * worth in one set of papers. Timed papers count most, older papers less
 * (half-life 60 days), repeats less (0.5^n), and a part shared by two topics
 * counts 0.8 as evidence for each. Topics with too little evidence are listed
 * separately as "not enough evidence" (D-033).
 */
import type { SubjectSpec } from "./subjects";

export type Condition = "timed" | "untimed" | "help";

export const RANKING_DEFAULTS = {
  conditionWeight: { timed: 1.0, untimed: 0.7, help: 0.4, unknown: 0.7 } as Record<Condition | "unknown", number>,
  halfLifeDays: 60,
  unknownDateAgeDays: 120,
  repeatFactor: 0.5,
  splitEvidence: 0.8,
  minWeightedMarks: 5,
  minPapers: 2,
  priorMarks: 5,
  weakAt: 0.35,
  strongAt: 0.15,
};
export type RankingOptions = typeof RANKING_DEFAULTS;

export interface RankPart {
  label: string;
  marks: number;
  topics: readonly string[];
}
export interface RankPaper {
  id: string;
  component: string;
  name: string;
  parts: readonly RankPart[];
}
export interface RankAttempt {
  id: string;
  paperId: string;
  /** "YYYY-MM-DD", or null for an old paper with no date. */
  date: string | null;
  condition: Condition | null;
  /** Marks scored per part label, or "skip". Missing = not entered (left out). */
  results: Readonly<Record<string, number | "skip">>;
}

export type Label = "weak" | "strong" | "not enough evidence" | "";

export interface TopicRow {
  code: string;
  title: string;
  rawAvailable: number;
  rawLost: number;
  rawShare: number | null;
  parts: number;
  splitParts: number;
  papers: number;
  repeatsUsed: number;
  weightedAvailable: number;
  weightedLost: number;
  adjustedShare: number;
  marksPerSet: number;
  /** True when some evidence came from parts shared with another topic. */
  estimate: boolean;
  lastEvidence: string | null;
  revisedSince: boolean;
  atStake: number | null;
  label: Label;
}

export interface Ranking {
  today: string;
  average: number;
  attempts: { id: string; weight: number; repeatNumber: number }[];
  ranked: TopicRow[];
  strong: TopicRow[];
  notEnoughEvidence: TopicRow[];
  untested: { code: string; title: string; marksPerSet: number }[];
}

const dayMs = 86_400_000;
const daysBetween = (a: string, b: string) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / dayMs;
const round = (x: number, dp = 2) => Math.round(x * 10 ** dp) / 10 ** dp;

export function attemptWeight(attempt: Pick<RankAttempt, "date" | "condition">, repeatNumber: number, today: string, o: RankingOptions = RANKING_DEFAULTS) {
  const c = o.conditionWeight[attempt.condition ?? "unknown"] ?? o.conditionWeight.unknown;
  const age = attempt.date ? Math.max(0, daysBetween(attempt.date, today)) : o.unknownDateAgeDays;
  const r = 0.5 ** (age / o.halfLifeDays);
  const p = o.repeatFactor ** repeatNumber;
  return { weight: c * r * p, condition: c, recency: r, repeat: p, ageDays: age };
}

/** Repeat number of each attempt: undated sittings first, then by date, then by the order logged. */
function repeatNumbers(attempts: readonly RankAttempt[]): Map<string, number> {
  const byPaper = new Map<string, { a: RankAttempt; i: number }[]>();
  attempts.forEach((a, i) => byPaper.set(a.paperId, [...(byPaper.get(a.paperId) ?? []), { a, i }]));
  const n = new Map<string, number>();
  for (const list of byPaper.values()) {
    list
      .sort((x, y) => {
        const dx = x.a.date ?? "", dy = y.a.date ?? "";
        return dx < dy ? -1 : dx > dy ? 1 : x.i - y.i;
      })
      .forEach((e, k) => n.set(e.a.id, k));
  }
  return n;
}

export function rank(
  spec: SubjectSpec,
  papers: readonly RankPaper[],
  attempts: readonly RankAttempt[],
  today: string,
  opts: Partial<RankingOptions> & { lastRevised?: Readonly<Record<string, string>> } = {},
): Ranking {
  const o: RankingOptions = { ...RANKING_DEFAULTS, ...opts };
  const paperById = new Map(papers.map((p) => [p.id, p]));
  const titles = new Map(spec.topics.map(([c, t]) => [c, t]));

  interface Acc { rawAvailable: number; rawLost: number; parts: number; splitParts: number; papers: Set<string>; repeatsUsed: number; wAvailable: number; wLost: number; lastEvidence: string | null }
  const stats = new Map<string, Acc>();
  const S = (code: string) => {
    let s = stats.get(code);
    if (!s) stats.set(code, (s = { rawAvailable: 0, rawLost: 0, parts: 0, splitParts: 0, papers: new Set(), repeatsUsed: 0, wAvailable: 0, wLost: 0, lastEvidence: null }));
    return s;
  };

  // 1. Evidence from attempts.
  const reps = repeatNumbers(attempts);
  const explained: Ranking["attempts"] = [];
  for (const att of attempts) {
    const paper = paperById.get(att.paperId);
    if (!paper) continue;
    const repeatNumber = reps.get(att.id) ?? 0;
    const w = attemptWeight(att, repeatNumber, today, o);
    explained.push({ id: att.id, weight: round(w.weight, 3), repeatNumber });
    for (const part of paper.parts) {
      const scored = att.results[part.label];
      if (scored === undefined || scored === "skip") continue; // skipped: left out (D-033)
      const k = part.topics.length;
      const e = k > 1 ? o.splitEvidence : 1;
      for (const code of part.topics) {
        const s = S(code);
        const avail = part.marks / k;
        const lost = (part.marks - scored) / k; // marks conserved (D-028)
        s.rawAvailable += avail;
        s.rawLost += lost;
        s.parts += 1;
        if (k > 1) s.splitParts += 1;
        s.papers.add(paper.id);
        if (repeatNumber > 0) s.repeatsUsed += 1;
        s.wAvailable += w.weight * e * avail;
        s.wLost += w.weight * e * lost;
        if (att.date && (!s.lastEvidence || att.date > s.lastEvidence)) s.lastEvidence = att.date;
      }
    }
  }

  // 2. Marks a topic is worth in one set of papers (one of each component), from the papers' mappings.
  const perComponent = new Map<string, { papers: number; marks: Map<string, number> }>();
  for (const p of papers) {
    let c = perComponent.get(p.component);
    if (!c) perComponent.set(p.component, (c = { papers: 0, marks: new Map() }));
    c.papers += 1;
    for (const part of p.parts) for (const code of part.topics) c.marks.set(code, (c.marks.get(code) ?? 0) + part.marks / part.topics.length);
  }
  const marksPerSet = (code: string) => [...perComponent.values()].reduce((t, c) => t + (c.marks.get(code) ?? 0) / c.papers, 0);

  // 3. Average, adjusted shares, labels and order.
  let sumA = 0, sumL = 0;
  for (const s of stats.values()) { sumA += s.wAvailable; sumL += s.wLost; }
  const average = sumA > 0 ? sumL / sumA : 0;

  const ranked: TopicRow[] = [], strong: TopicRow[] = [], notEnough: TopicRow[] = [];
  const untested: Ranking["untested"] = [];
  for (const [code, title] of spec.topics) {
    const s = stats.get(code);
    if (!s) {
      untested.push({ code, title, marksPerSet: round(marksPerSet(code), 1) });
      continue;
    }
    const adjusted = (s.wLost + o.priorMarks * average) / (s.wAvailable + o.priorMarks);
    const rev = opts.lastRevised?.[code];
    const row: TopicRow = {
      code, title: titles.get(code) ?? "(unknown topic)",
      rawAvailable: round(s.rawAvailable, 1), rawLost: round(s.rawLost, 1),
      rawShare: s.rawAvailable > 0 ? round(s.rawLost / s.rawAvailable, 3) : null,
      parts: s.parts, splitParts: s.splitParts, papers: s.papers.size, repeatsUsed: s.repeatsUsed,
      weightedAvailable: round(s.wAvailable, 2), weightedLost: round(s.wLost, 2),
      adjustedShare: round(adjusted, 3), marksPerSet: round(marksPerSet(code), 1),
      estimate: s.splitParts > 0, lastEvidence: s.lastEvidence,
      revisedSince: !!(rev && s.lastEvidence && rev > s.lastEvidence),
      atStake: null, label: "",
    };
    if (s.wAvailable < o.minWeightedMarks || s.papers.size < o.minPapers) {
      row.label = "not enough evidence";
      notEnough.push(row);
      continue;
    }
    row.atStake = round(adjusted * marksPerSet(code), 2);
    row.label = adjusted >= o.weakAt ? "weak" : adjusted <= o.strongAt ? "strong" : "";
    (row.label === "strong" ? strong : ranked).push(row);
  }
  ranked.sort((a, b) => b.atStake! - a.atStake! || b.adjustedShare - a.adjustedShare || (a.code < b.code ? -1 : 1));
  strong.sort((a, b) => a.adjustedShare - b.adjustedShare || (a.code < b.code ? -1 : 1));
  notEnough.sort((a, b) => b.marksPerSet - a.marksPerSet || (a.code < b.code ? -1 : 1));

  return { today, average: round(average, 3), attempts: explained, ranked, strong, notEnoughEvidence: notEnough, untested };
}

/** One sentence per topic, in the words Academy and Cockpit use. */
export function explain(row: TopicRow): string {
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  let s = `${row.code} ${row.title}: lost ${row.rawLost} of ${row.rawAvailable} marks (${pct(row.rawShare ?? 0)}) over ${row.papers} paper${row.papers === 1 ? "" : "s"}`;
  if (row.label === "not enough evidence") return `${s}. Not enough evidence yet: try a few questions.`;
  if (row.label === "strong") return `${s}. Strong.`;
  s += `; worth about ${row.marksPerSet} marks a set, so about ${row.atStake} marks at stake`;
  if (row.estimate) s += " (estimate: includes parts shared with another topic)";
  if (row.revisedSince) s += ". Revised since your last paper on it: try a few questions to confirm";
  return `${s}.`;
}
