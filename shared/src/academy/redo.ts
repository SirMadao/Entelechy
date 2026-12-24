/**
 * Redo: past-paper questions that lost marks, brought back to try again (D-096).
 *
 * A question is due a week after the paper, and again three weeks after Dan
 * gets it right. Right twice and it is done; wrong and it is due again in a
 * week. Everything is worked out from marks already logged, so there is
 * nothing to set up. Redos never touch the paper's marks, the topic ranking
 * (D-041) or XP.
 */
import type { EntRecord } from "../records";
import { lostParts } from "./mistakes";
import type { AttemptView, PaperView } from "./papers";
import { daysBetween, type ExamDate } from "./revision";

/** Provisional, like D-041's constants. */
export const REDO_DEFAULTS = { firstDays: 7, againDays: 21, rights: 2, beforeExamDays: 3 };

export type RedoResult = "right" | "wrong" | "drop";

/** One answer Dan gave. */
export interface Redo { id: string; attemptId: string; part: string; result: RedoResult; on: string; createdAt: number }

/** Live redos, oldest first. */
export function foldRedos(records: readonly EntRecord[]): Redo[] {
  const undone = new Set(records.filter((r) => r.kind === "redo.delete").map((r) => r.ref));
  return records
    .filter((r): r is EntRecord<"redo.done"> => r.kind === "redo.done" && !undone.has(r.ref))
    .map((r) => ({ id: r.ref, ...r.body, createdAt: r.createdAt }))
    .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
}

export interface RedoItem {
  attemptId: string;
  paper: PaperView;
  part: string;
  topics: string[];
  marks: number;
  lost: number;
  /** Times right in a row so far. */
  rights: number;
  /** The day it is due. */
  due: string;
}

const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/**
 * Every question still to redo, soonest due first, then most marks lost.
 *
 * Only a paper's latest marked sitting counts, so sitting it again replaces
 * the old list. Careless slips are left out: Dan could already do those. A
 * paper sat on an unknown date is left out too, so importing old papers
 * doesn't bring a flood. A question is brought forward to be ready before its
 * exam, and goes once the exam has passed.
 */
export function redoList(
  papers: readonly PaperView[],
  attempts: readonly AttemptView[],
  redos: readonly Redo[],
  exams: readonly ExamDate[],
  today: string,
  o = REDO_DEFAULTS,
): RedoItem[] {
  const latest = new Map<string, AttemptView>();
  for (const a of attempts) {
    if (a.deleted || !a.satOn || a.marksAt === null) continue;
    const was = latest.get(a.paperId);
    if (!was || a.satOn > was.satOn! || (a.satOn === was.satOn && a.createdAt > was.createdAt)) latest.set(a.paperId, a);
  }
  const answers = new Map<string, Redo[]>();
  for (const r of redos) {
    const key = `${r.attemptId} ${r.part}`;
    answers.set(key, [...(answers.get(key) ?? []), r]);
  }

  const out: RedoItem[] = [];
  for (const paper of papers) {
    const attempt = latest.get(paper.id);
    if (paper.deleted || !attempt) continue;
    const exam = exams.find((e) => e.subject === paper.subject && e.component === paper.component)?.day ?? null;
    if (exam && exam <= today) continue;
    for (const lost of lostParts(paper, attempt)) {
      if (lost.type === "slip") continue;
      let rights = 0;
      let from = attempt.satOn!;
      let dropped = false;
      for (const r of answers.get(`${attempt.id} ${lost.label}`) ?? []) {
        if (r.result === "drop") dropped = true;
        rights = r.result === "right" ? rights + 1 : 0;
        from = r.on;
      }
      if (dropped || rights >= o.rights) continue;
      let due = addDays(from, rights ? o.againDays : o.firstDays);
      if (exam) {
        const ready = addDays(exam, -o.beforeExamDays);
        const soonest = addDays(from, 1);
        if (due > ready) due = ready > soonest ? ready : soonest;
      }
      const part = paper.parts.find((p) => p.label === lost.label)!;
      out.push({ attemptId: attempt.id, paper, part: part.label, topics: part.topics, marks: part.marks, lost: lost.lost, rights, due });
    }
  }
  return out.sort((a, b) => a.due.localeCompare(b.due) || b.lost - a.lost || a.paper.createdAt - b.paper.createdAt || a.part.localeCompare(b.part, "en", { numeric: true }));
}

/** Days until something is due; 0 or less means now. */
export const dueIn = (item: Pick<RedoItem, "due">, today: string) => daysBetween(today, item.due);
