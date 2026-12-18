/**
 * Weekly quests (D-018, D-054). Entelechy suggests quests each week from
 * Dan's own recent figures; Dan accepts up to three. Each pays a fixed XP
 * reward once, when it is finished, and missing one costs nothing.
 *
 * Rules (from Euly's progression review): progress counts only from the moment
 * a quest is accepted until the week ends (Monday 00:00 London), so a quest
 * already done cannot be accepted for free; the target is fixed when
 * accepted; each quest pays once, identified by its own ID. Everything is
 * worked out from records, so deleting the paper or session that finished a
 * quest takes the reward back (D-029). Revision ticks never count: they are
 * too easy to farm (D-018).
 */
import { attemptTotal, rankingInputs } from "../academy/papers";
import { rank } from "../academy/ranking";
import { SUBJECTS, subject, topicTitle } from "../academy/subjects";
import { addDays } from "../chronos";
import { dayKey } from "../day";
import type { EntRecord } from "../records";
import type { XpGain } from "../xp";
import {
  athleteAmounts, CHESS_ACTIVITY, clip, markedAt, minutes, piecesByDay, PIANO_ACTIVITY, reachedAt, total, weekEnd, weekOf, weekStart,
  type Facts,
} from "./facts";
import { QUEST_INFO, QUESTS_PER_WEEK, SWEEP_XP, type QuestBody, type QuestKind } from "./quest-kinds";

export interface QuestView extends QuestBody {
  id: string;
  acceptedAt: number;
  /** When Dan gave it up, or null. */
  droppedAt: number | null;
}

const order = (a: { createdAt: number; id: string }, b: { createdAt: number; id: string }) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1);

export function foldQuests(records: readonly EntRecord[]): QuestView[] {
  const accepts = records.filter((r): r is EntRecord<"quest.accept"> => r.kind === "quest.accept").sort(order);
  const drops = records.filter((r) => r.kind === "quest.drop").sort(order);
  const out = new Map<string, QuestView>();
  for (const r of accepts) {
    if (out.has(r.ref)) continue; // the first accept wins
    out.set(r.ref, { ...r.body, id: r.ref, acceptedAt: r.createdAt, droppedAt: null });
  }
  for (const d of drops) {
    const q = out.get(d.ref);
    if (q && q.droppedAt === null) q.droppedAt = Math.max(d.createdAt, q.acceptedAt);
  }
  return [...out.values()].sort((a, b) => a.acceptedAt - b.acceptedAt || (a.id < b.id ? -1 : 1));
}

/* ---------- progress ---------- */

/** Dated progress towards one quest, oldest first. `need` is the amount that finishes it. */
interface Progress { amounts: { at: number; amount: number }[]; need: number }

const DAY_MS_NEEDED = 30 * 60_000;
const DEEP_MS = 90 * 60_000;

function progressOf(q: QuestBody, facts: Facts, from: number, to: number): Progress {
  const inWindow = (at: number) => at >= from && at < to;
  const one = (at: number) => ({ at, amount: 1 });
  switch (q.kind) {
    case "focus":
      return { amounts: minutes(clip(facts.pieces, from, to)), need: q.target * 60 };
    case "chess":
    case "piano": {
      const activity = q.kind === "chess" ? CHESS_ACTIVITY : PIANO_ACTIVITY;
      return { amounts: minutes(clip(facts.pieces.filter((p) => p.activityId === activity), from, to)), need: q.target };
    }
    case "days": {
      const byDay = new Map<string, number>();
      const amounts: Progress["amounts"] = [];
      for (const p of piecesByDay(clip(facts.pieces, from, to))) {
        const before = byDay.get(p.day) ?? 0;
        const after = before + (p.to - p.from);
        byDay.set(p.day, after);
        if (before < DAY_MS_NEEDED && after >= DAY_MS_NEEDED) amounts.push(one(p.to));
      }
      return { amounts, need: q.target };
    }
    case "papers":
      return { amounts: facts.logged.filter((l) => inWindow(l.at)).map((l) => one(l.at)), need: q.target };
    case "subjects": {
      const seen = new Set<string>();
      const amounts: Progress["amounts"] = [];
      for (const l of facts.logged) {
        if (!inWindow(l.at) || seen.has(l.subject)) continue;
        seen.add(l.subject);
        amounts.push(one(l.at));
      }
      return { amounts, need: q.target };
    }
    case "weakspot": {
      const topic = q.topic;
      const times: number[] = [];
      if (topic) {
        const papers = new Map(facts.papers.map((p) => [p.id, p]));
        for (const a of facts.attempts) {
          const paper = papers.get(a.paperId);
          if (!paper || paper.subject !== topic.subject) continue;
          for (const part of paper.parts) {
            if (!part.topics.includes(topic.code)) continue;
            const at = markedAt(a, part.label);
            if (at !== null && inWindow(at)) times.push(at);
          }
        }
      }
      times.sort((a, b) => a - b);
      return { amounts: times.slice(0, 1).map(one), need: 1 };
    }
    case "plans": {
      const kept = facts.baseLedger.filter((g) => g.source === "plan" && inWindow(g.at));
      return { amounts: kept.map((g) => one(g.at)), need: q.target };
    }
    case "deep": {
      const done = facts.sessions.filter((s) => !s.paused && s.creditedMs >= DEEP_MS && s.start >= from && inWindow(s.end) && !s.live);
      return { amounts: done.map((s) => one(s.end)), need: 1 };
    }
    case "workout":
    case "morning":
    case "night":
    case "match":
    case "test":
      return { amounts: athleteAmounts(facts.athlete, q.kind, from, to), need: q.target };
    case "mistakes": {
      const times: number[] = [];
      const papers = new Map(facts.papers.map((p) => [p.id, p]));
      for (const a of facts.attempts) {
        const paper = papers.get(a.paperId)!;
        if (!attemptTotal(paper, a).fullyLogged) continue;
        const lost = paper.parts.filter((p) => typeof a.marks[p.label] === "number" && (a.marks[p.label] as number) < p.marks);
        if (lost.length === 0) continue;
        // The first moment every part with lost marks had a mistake type.
        const types: Record<string, string | null> = {};
        let at: number | null = null;
        for (const entry of a.marksLog ?? [{ at: a.marksAt ?? a.createdAt, marks: a.marks, mistakes: a.mistakes }]) {
          Object.assign(types, entry.mistakes);
          if (lost.every((p) => types[p.label])) { at = entry.at; break; }
        }
        if (at !== null && inWindow(at)) times.push(at);
      }
      times.sort((a, b) => a - b);
      return { amounts: times.map(one), need: 1 };
    }
  }
}

/* ---------- status ---------- */

export type QuestState = "active" | "complete" | "dropped" | "missed" | "void";

export interface QuestStatus extends QuestView {
  name: string;
  text: string;
  reward: number;
  /** Progress in the quest's own unit (hours for "focus"), and the target. */
  have: number;
  need: number;
  unit: string;
  /**
   * active: under way; complete: finished, reward earned; dropped: given up;
   * missed: the week ended first (no penalty); void: not counted, because the
   * week already had three quests or this one, or it was accepted outside its week.
   */
  state: QuestState;
  completedAt: number | null;
}

/** The title of a weakspot quest's topic, for its text. */
function topicName(q: QuestBody): string | undefined {
  if (!q.topic) return undefined;
  const spec = subject(q.topic.subject);
  return spec ? `${topicTitle(spec, q.topic.code) ?? q.topic.code} (${spec.name})` : q.topic.code;
}

export function questStatuses(facts: Facts, quests: readonly QuestView[]): QuestStatus[] {
  const now = facts.now;
  const out: QuestStatus[] = [];
  const byWeek = new Map<string, QuestView[]>();
  for (const q of quests) byWeek.set(q.week, [...(byWeek.get(q.week) ?? []), q]);
  for (const [week, list] of byWeek) {
    const start = weekStart(week);
    const end = weekEnd(week);
    const taken: QuestView[] = [];
    for (const q of list) {
      const info = QUEST_INFO[q.kind];
      const base = { ...q, name: info.name, text: info.text(q.target, topicName(q)), reward: info.reward(q.target), unit: info.unit(q.target) };
      // Slots: three at a time; a quest dropped before this one was accepted frees its slot.
      const holding = taken.filter((t) => t.droppedAt === null || t.droppedAt > q.acceptedAt);
      const duplicate = holding.some((t) => t.kind === q.kind && t.topic?.code === q.topic?.code);
      if (q.acceptedAt < start || q.acceptedAt >= end || holding.length >= QUESTS_PER_WEEK || duplicate) {
        out.push({ ...base, have: 0, need: q.target, state: "void", completedAt: null });
        continue;
      }
      taken.push(q);
      const stop = Math.min(end, q.droppedAt ?? Infinity, now + 1);
      const p = progressOf(q, facts, q.acceptedAt, stop);
      const done = reachedAt(p.amounts, p.need);
      const scale = q.kind === "focus" ? 60 : 1;
      const have = Math.min(p.need, total(p.amounts)) / scale;
      const state: QuestState = done !== null ? "complete" : q.droppedAt !== null ? "dropped" : now >= end ? "missed" : "active";
      out.push({ ...base, have: Math.floor(have * 10) / 10, need: p.need / scale, state, completedAt: done });
    }
  }
  return out.sort((a, b) => a.acceptedAt - b.acceptedAt || (a.id < b.id ? -1 : 1));
}

/** Weeks where all three quests were finished: a "Full sweep" bonus each. */
export function sweeps(statuses: readonly QuestStatus[]): { week: string; at: number }[] {
  const byWeek = new Map<string, QuestStatus[]>();
  for (const s of statuses) if (s.state === "complete" || s.state === "active" || s.state === "missed") byWeek.set(s.week, [...(byWeek.get(s.week) ?? []), s]);
  const out: { week: string; at: number }[] = [];
  for (const [week, list] of byWeek) {
    const done = list.filter((s) => s.state === "complete");
    if (done.length >= QUESTS_PER_WEEK && done.length === list.length) out.push({ week, at: Math.max(...done.map((s) => s.completedAt!)) });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** XP from quests, for the ledger: each finished quest once, and each sweep once. */
export function questGains(statuses: readonly QuestStatus[]): XpGain[] {
  const gains: XpGain[] = statuses.filter((s) => s.state === "complete").map((s) => ({ at: s.completedAt!, source: "quest", ref: s.id, xp: s.reward }));
  for (const s of sweeps(statuses)) gains.push({ at: s.at, source: "quest", ref: `sweep:${s.week}`, xp: SWEEP_XP });
  return gains.sort((a, b) => a.at - b.at);
}

/* ---------- suggestions ---------- */

export interface QuestOffer extends QuestBody {
  name: string;
  text: string;
  reward: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/**
 * This week's suggested quests, sized from the four weeks before it so they
 * stretch Dan a little without being out of reach. Kinds already accepted this
 * week are left out. The weak-spot quest picks the topic with the most marks at
 * stake across subjects (D-041).
 */
export function suggestQuests(facts: Facts, quests: readonly QuestView[], now = facts.now): QuestOffer[] {
  const week = weekOf(now);
  const histFrom = weekStart(addDays(week, -28));
  const histTo = weekStart(week);
  const first = Math.min(facts.pieces[0]?.from ?? Infinity, facts.logged[0]?.at ?? Infinity);
  // Average over the weeks Dan has actually been using the app (at most four).
  const weeks = first >= histTo ? 0 : clamp(Math.ceil((histTo - Math.max(first, histFrom)) / (7 * 86_400_000)), 1, 4);
  const avg = (n: number) => (weeks ? n / weeks : null);
  const hist = clip(facts.pieces, histFrom, histTo);
  const hours = avg(total(minutes(hist)) / 60);
  const days = avg(new Set(piecesByDay(hist).filter((p) => p.to - p.from > 0).map((p) => p.day)).size);
  const papers = avg(facts.logged.filter((l) => l.at >= histFrom && l.at < histTo).length);
  const kept = avg(facts.baseLedger.filter((g) => g.source === "plan" && g.at >= histFrom && g.at < histTo).length);
  const practice = (activity: string) => avg(total(minutes(hist.filter((p) => p.activityId === activity))));
  const athlete = (kind: "workout" | "morning" | "night" | "match" | "test") => avg(athleteAmounts(facts.athlete, kind, histFrom, histTo).length);
  const to15 = (m: number) => Math.round(m / 15) * 15;

  const offers: QuestBody[] = [
    { week, kind: "focus", target: hours === null || hours < 1 ? 5 : clamp(Math.ceil(hours * 1.1), 3, 40) },
    { week, kind: "days", target: days === null ? 3 : clamp(Math.round(days) + 1, 2, 7) },
    { week, kind: "papers", target: papers === null ? 1 : clamp(Math.round(papers) + 1, 1, 5) },
  ];
  const weak = weakestTopic(facts, dayKey(now));
  if (weak) offers.push({ week, kind: "weakspot", target: 1, topic: weak });
  offers.push(
    { week, kind: "subjects", target: 2 },
    { week, kind: "plans", target: kept === null ? 3 : clamp(Math.round(kept) + 1, 2, 15) },
    { week, kind: "deep", target: 1 },
  );
  if (facts.logged.length) offers.push({ week, kind: "mistakes", target: 1 });
  const chess = practice(CHESS_ACTIVITY);
  const piano = practice(PIANO_ACTIVITY);
  offers.push(
    { week, kind: "chess", target: chess === null || chess < 30 ? 60 : clamp(to15(chess * 1.1), 30, 600) },
    { week, kind: "piano", target: piano === null || piano < 30 ? 60 : clamp(to15(piano * 1.1), 30, 600) },
  );
  if (facts.athlete) {
    const workouts = athlete("workout");
    const mornings = athlete("morning");
    const nights = athlete("night");
    offers.push(
      { week, kind: "workout", target: workouts === null || workouts < 1 ? 2 : clamp(Math.round(workouts) + 1, 1, 7) },
      { week, kind: "morning", target: mornings === null || mornings < 1 ? 4 : clamp(Math.round(mornings) + 1, 2, 7) },
      { week, kind: "night", target: nights === null || nights < 1 ? 4 : clamp(Math.round(nights) + 1, 2, 7) },
    );
    const matches = athlete("match");
    const tests = athlete("test");
    offers.push(
      { week, kind: "match", target: matches === null || matches < 1 ? 1 : clamp(Math.round(matches), 1, 4) },
      { week, kind: "test", target: tests === null || tests < 1 ? 1 : clamp(Math.round(tests) + 1, 1, 4) },
    );
  }

  const accepted = new Set(quests.filter((q) => q.week === week && q.droppedAt === null).map((q) => q.kind as QuestKind));
  return offers
    .filter((o) => !accepted.has(o.kind))
    .map((o) => {
      const info = QUEST_INFO[o.kind];
      return { ...o, name: info.name, text: info.text(o.target, topicName(o)), reward: info.reward(o.target) };
    });
}

/** The topic with the most marks at stake in any subject (D-041), or null with no paper evidence. */
export function weakestTopic(facts: Facts, today: string): { subject: string; code: string } | null {
  let best: { subject: string; code: string; atStake: number } | null = null;
  for (const spec of SUBJECTS) {
    const inputs = rankingInputs(spec.id, facts.papers, facts.attempts);
    if (!inputs.attempts.length) continue;
    const top = rank(spec, inputs.papers, inputs.attempts, today).ranked.find((r) => r.rawLost > 0 && r.atStake !== null);
    if (top && (!best || top.atStake! > best.atStake)) best = { subject: spec.id, code: top.code, atStake: top.atStake! };
  }
  return best && { subject: best.subject, code: best.code };
}
