/**
 * Papers and attempts, worked out from their records (R10, D-050).
 *
 * A paper is its latest create-or-edit record (by createdAt, then ID); a
 * delete hides it. An attempt's marks take the latest value per part. Marks
 * for parts the paper no longer has are ignored, and a mark above the part's
 * marks is capped, so a corrected mapping never breaks a total.
 */
import type { EntRecord, MistakeType, PaperBody, SatCondition } from "../records";
import type { RankAttempt, RankPaper } from "./ranking";
import { subject } from "./subjects";

export interface PaperView extends PaperBody {
  id: string;
  createdAt: number;
  deleted: boolean;
}

export interface AttemptView {
  id: string;
  paperId: string;
  condition: SatCondition;
  satOn: string | null;
  createdAt: number;
  /** When marks were last entered, or null before any (dates the paper award, D-053). */
  marksAt: number | null;
  marks: Record<string, number | "skip">;
  mistakes: Record<string, MistakeType>;
  /** Each marks record in order, so progression can tell when a paper became fully logged (D-054). Null clears a type. */
  marksLog?: { at: number; marks: Record<string, number | "skip">; mistakes: Record<string, MistakeType | null> }[];
  deleted: boolean;
}

const latestFirst = (a: EntRecord, b: EntRecord) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1);

export function foldPapers(records: readonly EntRecord[]): PaperView[] {
  const byRef = new Map<string, EntRecord[]>();
  for (const r of records) if (r.kind.startsWith("paper.")) byRef.set(r.ref, [...(byRef.get(r.ref) ?? []), r]);
  const out: PaperView[] = [];
  for (const [id, recs] of byRef) {
    const versions = recs.filter((r) => r.kind === "paper.create" || r.kind === "paper.edit").sort(latestFirst);
    const created = versions.find((r) => r.kind === "paper.create");
    if (!created) continue; // an edit that arrived before its create
    const latest = versions[versions.length - 1] as EntRecord<"paper.edit">;
    // Subject and component are fixed at creation: an edit can't move a paper.
    const body = { ...latest.body, subject: (created.body as PaperBody).subject, component: (created.body as PaperBody).component };
    out.push({ id, createdAt: created.createdAt, deleted: recs.some((r) => r.kind === "paper.delete"), ...body });
  }
  return out.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
}

export function foldAttempts(records: readonly EntRecord[]): AttemptView[] {
  const byRef = new Map<string, EntRecord[]>();
  for (const r of records) if (r.kind.startsWith("attempt.")) byRef.set(r.ref, [...(byRef.get(r.ref) ?? []), r]);
  const out: AttemptView[] = [];
  for (const [id, recs] of byRef) {
    const created = recs.filter((r): r is EntRecord<"attempt.create"> => r.kind === "attempt.create").sort(latestFirst)[0];
    if (!created) continue;
    const marks: Record<string, number | "skip"> = {};
    const mistakes: Record<string, MistakeType> = {};
    let marksAt: number | null = null;
    const marksLog: NonNullable<AttemptView["marksLog"]> = [];
    for (const m of recs.filter((r): r is EntRecord<"attempt.marks"> => r.kind === "attempt.marks").sort(latestFirst)) {
      Object.assign(marks, m.body.marks);
      marksAt = m.createdAt;
      for (const [label, type] of Object.entries(m.body.mistakes ?? {})) {
        if (type === null) delete mistakes[label];
        else mistakes[label] = type;
      }
      marksLog.push({ at: m.createdAt, marks: m.body.marks, mistakes: m.body.mistakes ?? {} });
    }
    out.push({
      id,
      paperId: created.body.paperId,
      condition: created.body.condition,
      satOn: created.body.satOn,
      createdAt: created.createdAt,
      marksAt,
      marks,
      mistakes,
      marksLog,
      deleted: recs.some((r) => r.kind === "attempt.delete"),
    });
  }
  return out.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
}

/** An attempt's marks, limited to the paper's current parts and capped at each part's marks. */
export function marksFor(paper: PaperView, attempt: AttemptView): Record<string, number | "skip"> {
  const out: Record<string, number | "skip"> = {};
  for (const part of paper.parts) {
    const v = attempt.marks[part.label];
    if (v === undefined) continue;
    out[part.label] = v === "skip" ? "skip" : Math.min(v, part.marks);
  }
  return out;
}

export interface AttemptTotal {
  scored: number;
  /** Marks available on the parts that were attempted (skipped parts are left out, D-033). */
  available: number;
  /** Marks available on the whole paper. */
  paperMarks: number;
  entered: number;
  skipped: number;
  /** Every part has a mark or a skip, and the paper has parts. */
  complete: boolean;
  /**
   * Complete with nothing skipped: earns the fixed logging award (D-018, D-033).
   * The award's size is left to R6a.
   */
  fullyLogged: boolean;
}

export function attemptTotal(paper: PaperView, attempt: AttemptView): AttemptTotal {
  const m = marksFor(paper, attempt);
  let scored = 0;
  let available = 0;
  let skipped = 0;
  let entered = 0;
  for (const part of paper.parts) {
    const v = m[part.label];
    if (v === undefined) continue;
    entered++;
    if (v === "skip") skipped++;
    else {
      scored += v;
      available += part.marks;
    }
  }
  const complete = paper.parts.length > 0 && entered === paper.parts.length;
  return {
    scored,
    available,
    paperMarks: paper.parts.reduce((s, p) => s + p.marks, 0),
    entered,
    skipped,
    complete,
    fullyLogged: complete && skipped === 0,
  };
}

/** A paper's display name: "AQA Maths P1 · June 2023". */
export function paperName(paper: Pick<PaperBody, "subject" | "component" | "series">): string {
  const spec = subject(paper.subject);
  return `${spec?.name ?? paper.subject} ${paper.component} · ${paper.series}`;
}

/** The inputs to the ranking (D-041) for one subject, leaving out deleted papers and attempts. */
export function rankingInputs(subjectId: string, papers: readonly PaperView[], attempts: readonly AttemptView[]): { papers: RankPaper[]; attempts: RankAttempt[] } {
  const live = papers.filter((p) => !p.deleted && p.subject === subjectId);
  const byId = new Map(live.map((p) => [p.id, p]));
  return {
    papers: live.map((p) => ({ id: p.id, component: p.component, name: paperName(p), parts: p.parts })),
    attempts: attempts
      .filter((a) => !a.deleted && byId.has(a.paperId))
      .map((a) => ({ id: a.id, paperId: a.paperId, date: a.satOn, condition: a.condition, results: marksFor(byId.get(a.paperId)!, a) })),
  };
}
