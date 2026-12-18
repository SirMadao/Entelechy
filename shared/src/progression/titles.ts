/**
 * Titles (D-026, D-029, D-054): names Dan can wear under his level. They come
 * from levels, focus hours and results. Results never earn XP; they earn
 * titles, so honest marking never costs anything (D-026).
 *
 * Every title is worked out from records as "the best that ever happened", so
 * a lower score later never takes one away (D-029), while deleting the paper
 * that earned it does. D-050 had planned to store score titles once earned;
 * working them out gives the same guarantee and keeps corrections honest.
 */
import { rankingInputs } from "../academy/papers";
import { rank, type Label } from "../academy/ranking";
import { SUBJECTS, topicTitle } from "../academy/subjects";
import { dayKey } from "../day";
import type { EntRecord } from "../records";
import { levelCost, type XpGain } from "../xp";
import { athleteAmounts, minutes, reachedAt, total, type Facts } from "./facts";

export type TitleGroup = "level" | "focus" | "result" | "topic" | "athlete";

export interface TitleStatus {
  id: string;
  name: string;
  group: TitleGroup;
  /** How it is earned, in plain words. */
  description: string;
  earnedAt: number | null;
  /** The record that earned it (an attempt ID), when there is one. */
  ref?: string;
  /** How far along Dan is, for locked titles. */
  progress?: { have: number; need: number };
}

/** The level path. Level 10 is about 170 focused hours on Euly's curve (D-053). */
export const LEVEL_TITLES: readonly (readonly [number, string])[] = [
  [1, "Initiate"], [3, "Seeker"], [5, "Apprentice"], [7, "Journeyman"], [10, "Adept"],
  [13, "Scholar"], [16, "Savant"], [20, "Master"], [25, "Sage"], [30, "Luminary"],
];

/** Athlete titles: kind, how many, name, description. */
const ATHLETE_TITLES = [
  ["workout", 50, "Athlete", "Log N workouts"],
  ["workout", 200, "Iron Body", "Log N workouts"],
  ["match", 10, "Squad Player", "Play N football matches"],
  ["match", 50, "First Teamer", "Play N football matches"],
  ["match", 150, "Club Legend", "Play N football matches"],
  ["test", 10, "Measured", "Log test results on N days"],
  ["test", 50, "Data-Driven Athlete", "Log test results on N days"],
] as const;

/** Focused hours. */
export const FOCUS_TITLES: readonly (readonly [number, string])[] = [
  [25, "Focused"], [100, "Deep Worker"], [250, "Ascetic"], [500, "Monk"], [1000, "Grandmaster of Focus"],
];

/** Best whole paper, timed or untimed (not "with help"), as a share of its marks. */
export const RESULT_TIERS: readonly (readonly [number, string])[] = [[0.5, "Iron"], [0.7, "Silver"], [0.85, "Gold"], [0.95, "Platinum"]];
export const SUBJECT_NOUNS: Record<string, string> = {
  "aqa-7357": "Mathematician",
  "edexcel-9fm0": "Further Mathematician",
  "ocr-h446": "Computer Scientist",
};

/** Topics turned from weak to strong. */
export const CONQUEST_TITLES: readonly (readonly [number, string])[] = [[3, "Breaker"], [10, "Ironclad"]];

/** Lifetime XP needed to reach `level`. */
export function xpForLevel(level: number): number {
  let sum = 0;
  for (let l = 1; l < level; l++) sum += levelCost(l);
  return sum;
}

/** When the running XP total first reached `need`. */
export function xpReachedAt(ledger: readonly XpGain[], need: number): number | null {
  if (need <= 0) return ledger[0]?.at ?? null;
  return reachedAt(ledger.map((g) => ({ at: g.at, amount: g.xp })), need);
}

/** Topics that were weak at some point and later strong, with when, per subject (D-041 labels). */
export function conquests(facts: Facts): { subject: string; code: string; at: number }[] {
  const out: { subject: string; code: string; at: number }[] = [];
  for (const spec of SUBJECTS) {
    const inputs = rankingInputs(spec.id, facts.papers, facts.attempts);
    if (!inputs.attempts.length) continue;
    const views = new Map(facts.attempts.map((a) => [a.id, a]));
    // When each attempt's evidence arrived: its first marks.
    const entered = new Map(inputs.attempts.map((a) => {
      const v = views.get(a.id)!;
      return [a.id, v.marksLog?.[0]?.at ?? v.marksAt ?? v.createdAt] as const;
    }));
    const times = [...new Set(entered.values())].sort((a, b) => a - b);
    const everWeak = new Set<string>();
    const won = new Set<string>();
    for (const t of times) {
      const attempts = inputs.attempts.filter((a) => entered.get(a.id)! <= t);
      const r = rank(spec, inputs.papers, attempts, dayKey(t));
      const labels = new Map<string, Label>([...r.ranked, ...r.strong].map((row) => [row.code, row.label]));
      for (const [code, label] of labels) {
        if (label === "weak") everWeak.add(code);
        else if (label === "strong" && everWeak.has(code) && !won.has(code)) {
          won.add(code);
          out.push({ subject: spec.id, code, at: t });
        }
      }
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

export function titleStatuses(facts: Facts, ledger: readonly XpGain[]): TitleStatus[] {
  const out: TitleStatus[] = [];
  const xp = ledger.reduce((s, g) => s + g.xp, 0);

  for (const [level, name] of LEVEL_TITLES) {
    const need = xpForLevel(level);
    out.push({
      id: `level:${level}`, name, group: "level", description: `Reach level ${level}`,
      earnedAt: level === 1 ? (facts.pieces[0]?.to ?? ledger[0]?.at ?? 0) : xpReachedAt(ledger, need),
      progress: { have: Math.min(xp, need), need },
    });
  }

  const focus = minutes(facts.pieces);
  const hours = total(focus) / 60;
  for (const [h, name] of FOCUS_TITLES) {
    out.push({ id: `focus:${h}`, name, group: "focus", description: `Focus for ${h} hours in all`, earnedAt: reachedAt(focus, h * 60), progress: { have: Math.floor(hours), need: h } });
  }

  // Athlete titles (D-058): workouts, football matches and test days.
  for (const [kind, n, name, what] of ATHLETE_TITLES) {
    const done = athleteAmounts(facts.athlete, kind);
    out.push({ id: `athlete:${kind}:${n}`, name, group: "athlete", description: `${what.replace("N", String(n))}`, earnedAt: reachedAt(done, n), progress: { have: Math.min(done.length, n), need: n } });
  }

  for (const spec of SUBJECTS) {
    const noun = SUBJECT_NOUNS[spec.id] ?? spec.name;
    const fair = facts.logged.filter((l) => l.subject === spec.id && l.condition !== "help");
    const best = Math.max(0, ...fair.map((l) => l.share));
    for (const [share, tier] of RESULT_TIERS) {
      const first = fair.find((l) => l.share >= share - 1e-9);
      out.push({
        id: `result:${spec.id}:${tier.toLowerCase()}`, name: `${tier} ${noun}`, group: "result",
        description: `Score ${Math.round(share * 100)}% or more on a whole ${spec.name} paper, timed or untimed`,
        earnedAt: first?.at ?? null, ...(first ? { ref: first.attemptId } : {}), progress: { have: Math.round(best * 100), need: Math.round(share * 100) },
      });
    }
  }
  const flawless = facts.logged.find((l) => l.condition !== "help" && l.paperMarks > 0 && l.scored === l.paperMarks);
  out.push({ id: "result:flawless", name: "Flawless", group: "result", description: "Full marks on a whole paper, timed or untimed", earnedAt: flawless?.at ?? null, ...(flawless ? { ref: flawless.attemptId } : {}) });

  const won = conquests(facts);
  for (const w of won) {
    const spec = SUBJECTS.find((s) => s.id === w.subject)!;
    out.push({
      id: `topic:${w.subject}:${w.code}`, name: `Conqueror of ${topicTitle(spec, w.code) ?? w.code}`, group: "topic",
      description: `${spec.name} ${w.code} went from weak to strong in your past papers`, earnedAt: w.at,
    });
  }
  for (const [n, name] of CONQUEST_TITLES) {
    out.push({ id: `topic:count:${n}`, name, group: "topic", description: `Turn ${n} weak topics strong`, earnedAt: won[n - 1]?.at ?? null, progress: { have: Math.min(won.length, n), need: n } });
  }
  return out;
}

/** The title Dan chose to wear (latest `title.wear`), or null for the default. */
export function foldWorn(records: readonly EntRecord[]): string | null {
  const last = records
    .filter((r): r is EntRecord<"title.wear"> => r.kind === "title.wear")
    .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1))
    .pop();
  return last?.body.titleId ?? null;
}

/** The title shown under Dan's level: his choice if he still holds it, else his highest level title. */
export function wornTitle(titles: readonly TitleStatus[], chosen: string | null): TitleStatus {
  const held = titles.filter((t) => t.earnedAt !== null);
  return held.find((t) => t.id === chosen) ?? [...held].reverse().find((t) => t.group === "level") ?? titles[0]!;
}
