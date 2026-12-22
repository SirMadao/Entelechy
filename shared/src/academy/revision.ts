/**
 * Revision tracking and "Revise next" (D-018, D-051).
 *
 * Dan revises with Anki and past papers; Entelechy only records that a topic
 * was revised on a day (a tick). A topic's status comes from its last tick and
 * its past-paper evidence. "Revise next" puts topics losing marks in papers
 * first (the D-041 ranking), then topics with no paper evidence by time.
 */
import type { EntRecord } from "../records";
import type { Ranking, TopicRow } from "./ranking";
import { topicInStrand, topicOnComponent, type SubjectSpec } from "./subjects";

/** Provisional thresholds (D-051), like D-041's constants. */
export const REVISION_DEFAULTS = { recentDays: 7, staleDays: 14, overdueDays: 28 };

export type TopicStatus = "never" | "recent" | "ok" | "stale" | "overdue";

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** "Today", "1 day" or "12 days", for countdowns. */
export const daysText = (n: number) => (n === 0 ? "Today" : `${n} ${n === 1 ? "day" : "days"}`);

/* ---------- Ticks ---------- */

export interface Tick { id: string; subject: string; topic: string; on: string }

/** Live ticks, newest day first. */
export function foldTicks(records: readonly EntRecord[]): Tick[] {
  const deleted = new Set(records.filter((r) => r.kind === "revision.delete").map((r) => r.ref));
  return records
    .filter((r): r is EntRecord<"revision.tick"> => r.kind === "revision.tick" && !deleted.has(r.ref))
    .map((r) => ({ id: r.ref, ...r.body }))
    .sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : a.id < b.id ? 1 : -1));
}

/** The last day each topic of a subject was revised. */
export function lastRevised(ticks: readonly Tick[], subjectId: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const t of ticks) if (t.subject === subjectId && (!out[t.topic] || t.on > out[t.topic]!)) out[t.topic] = t.on;
  return out;
}

/**
 * A topic's revision status. Stale also covers a topic that lost marks in a
 * paper sat after its last revision: the revision didn't hold.
 */
export function topicStatus(last: string | undefined, today: string, lostSince = false, o = REVISION_DEFAULTS): TopicStatus {
  if (!last) return "never";
  const age = daysBetween(last, today);
  if (age > o.overdueDays) return "overdue";
  if (age > o.staleDays || lostSince) return "stale";
  if (age <= o.recentDays) return "recent";
  return "ok";
}

/* ---------- Exam dates ---------- */

export interface ExamDate { subject: string; component: string; code: string; day: string | null; session: "AM" | "PM" }

/**
 * Summer 2027 dates. Edexcel's match the dates Dan kept in Euly; AQA's are
 * checked against AQA's own key dates page for 7357 (aqa.org.uk, read
 * 17 December 2026: 7357/1 26 May, /2 9 June, /3 16 June, all PM). OCR's are
 * the dates Dan kept in Euly. Dan can edit every one;
 * his statement of entry is the authority.
 */
export const EXAM_DEFAULTS: readonly ExamDate[] = [
  { subject: "aqa-7357", component: "P1", code: "7357/1", day: "2027-05-26", session: "PM" },
  { subject: "aqa-7357", component: "P2", code: "7357/2", day: "2027-06-09", session: "PM" },
  { subject: "aqa-7357", component: "P3", code: "7357/3", day: "2027-06-16", session: "PM" },
  { subject: "edexcel-9fm0", component: "CP1", code: "9FM0/01", day: "2027-05-12", session: "PM" },
  { subject: "edexcel-9fm0", component: "CP2", code: "9FM0/02", day: "2027-05-20", session: "PM" },
  { subject: "edexcel-9fm0", component: "FM1", code: "9FM0/3C", day: "2027-05-25", session: "PM" },
  { subject: "edexcel-9fm0", component: "FM2", code: "9FM0/4C", day: "2027-06-21", session: "PM" },
  { subject: "ocr-h446", component: "P1", code: "H446/01", day: "2027-06-07", session: "PM" },
  { subject: "ocr-h446", component: "P2", code: "H446/02", day: "2027-06-15", session: "AM" },
];

/** Dan's exam dates: the defaults with his edits (latest wins). */
export function foldExams(records: readonly EntRecord[]): ExamDate[] {
  const edits = records
    .filter((r): r is EntRecord<"exam.set"> => r.kind === "exam.set")
    .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  return EXAM_DEFAULTS.map((d) => {
    const last = edits.filter((e) => e.body.subject === d.subject && e.body.component === d.component).pop();
    return last ? { ...d, day: last.body.day, session: last.body.session } : { ...d };
  });
}

/* ---------- Revise next ---------- */

export interface NextItem {
  code: string;
  title: string;
  /** Why it is on the list, in plain words. */
  why: string;
  group: "marks" | "time";
  status: TopicStatus;
}

/**
 * "Revise next" for one subject (D-051). `components` limits it to topics
 * those papers can examine (the paper scope filter); `strand` limits it to one
 * strand, such as Mechanics (the strand filter).
 */
export function reviseNext(
  spec: SubjectSpec,
  ranking: Ranking,
  last: Readonly<Record<string, string>>,
  today: string,
  components: readonly string[] = Object.keys(spec.components),
  limit = 5,
  strand: string | null = null,
): NextItem[] {
  const inScope = (code: string) => topicInStrand(spec, strand, code) && components.some((c) => topicOnComponent(spec, c, code));
  const statusOf = (row: Pick<TopicRow, "code" | "lastEvidence" | "rawLost">) =>
    topicStatus(last[row.code], today, !!(row.lastEvidence && last[row.code] && row.lastEvidence > last[row.code]! && row.rawLost > 0));

  // 1. Marks lost in papers: the D-041 order, weakest first.
  const marks: NextItem[] = ranking.ranked
    .filter((r) => inScope(r.code) && r.rawLost > 0)
    .map((r) => ({
      code: r.code, title: r.title, group: "marks", status: statusOf(r),
      why: `Lost ${r.rawLost} of ${r.rawAvailable} marks · about ${r.atStake} at stake${last[r.code] ? ` · revised ${daysBetween(last[r.code]!, today)}d ago` : " · never revised"}`,
    }));

  // 2. No paper evidence yet: by time. Never revised first, then the longest since.
  const tested = new Set(ranking.ranked.map((r) => r.code).concat(ranking.strong.map((r) => r.code)));
  const evidence = new Map(ranking.notEnoughEvidence.map((r) => [r.code, r]));
  const time: (NextItem & { age: number })[] = [];
  for (const [code, title] of spec.topics) {
    if (tested.has(code) || !inScope(code)) continue;
    const row = evidence.get(code);
    const status = row ? statusOf(row) : topicStatus(last[code], today);
    if (status !== "never" && status !== "overdue" && status !== "stale") continue;
    const age = last[code] ? daysBetween(last[code]!, today) : Infinity;
    const why = status === "never"
      ? row ? "Never revised · not enough paper evidence yet" : "Never tested, never revised"
      : `${status === "overdue" ? `Overdue by ${daysText(age - REVISION_DEFAULTS.overdueDays)}` : "Stale"} · ${age} days since revised`;
    time.push({ code, title, why, group: "time", status, age });
  }
  time.sort((a, b) => b.age - a.age || a.code.localeCompare(b.code, "en", { numeric: true }));
  return [...marks, ...time.map(({ age: _age, ...rest }) => rest)].slice(0, limit);
}
