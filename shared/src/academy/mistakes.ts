/**
 * Mistake types on past papers (D-025).
 *
 * Dan can tag any part where marks were lost with why they went: a careless
 * slip, the wrong method, a topic he didn't know, or running out of time. The
 * tag is optional, so logging stays quick. This file works out which kind of
 * mistake costs the most marks.
 *
 * Only parts that lost marks count. A tag left on a part that was later
 * marked as full marks, skipped, or removed from the mapping is ignored.
 */
import type { MistakeType } from "../records";
import { marksFor, type AttemptView, type PaperView } from "./papers";

export const MISTAKE_TYPES: readonly MistakeType[] = ["slip", "method", "knowledge", "time"];

export const MISTAKE_LABEL: Record<MistakeType, string> = {
  slip: "Careless slip",
  method: "Wrong method",
  knowledge: "Didn't know it",
  time: "Ran out of time",
};

export interface LostPart {
  label: string;
  lost: number;
  type: MistakeType | null;
}

/** The parts of one sitting that lost marks, with their mistake type if tagged. */
export function lostParts(paper: PaperView, attempt: AttemptView): LostPart[] {
  const m = marksFor(paper, attempt);
  const out: LostPart[] = [];
  for (const part of paper.parts) {
    const v = m[part.label];
    if (typeof v !== "number" || v >= part.marks) continue;
    out.push({ label: part.label, lost: part.marks - v, type: attempt.mistakes[part.label] ?? null });
  }
  return out;
}

export interface MistakeRow {
  type: MistakeType;
  label: string;
  /** Marks lost on parts tagged with this type. */
  marks: number;
  parts: number;
  /** Share of the tagged lost marks, 0 to 1. */
  share: number;
}

export interface MistakeSummary {
  /** One row per type that has cost marks, most marks first. */
  rows: MistakeRow[];
  /** Lost marks with no type yet. */
  untagged: { marks: number; parts: number };
  /** All lost marks, tagged or not. */
  lost: number;
  /** The type that has cost the most marks, or null when nothing is tagged. */
  worst: MistakeType | null;
}

/**
 * Which mistake types cost the most marks, across every live sitting.
 * Pass a subject ID to look at one subject only.
 */
export function mistakeSummary(papers: readonly PaperView[], attempts: readonly AttemptView[], opts: { subject?: string } = {}): MistakeSummary {
  const live = new Map(papers.filter((p) => !p.deleted && (!opts.subject || p.subject === opts.subject)).map((p) => [p.id, p]));
  const byType = new Map<MistakeType, { marks: number; parts: number }>();
  const untagged = { marks: 0, parts: 0 };
  for (const a of attempts) {
    const paper = live.get(a.paperId);
    if (a.deleted || !paper) continue;
    for (const part of lostParts(paper, a)) {
      const bucket = part.type ? (byType.get(part.type) ?? { marks: 0, parts: 0 }) : untagged;
      bucket.marks += part.lost;
      bucket.parts++;
      if (part.type) byType.set(part.type, bucket);
    }
  }
  const tagged = [...byType.values()].reduce((s, b) => s + b.marks, 0);
  const order = (t: MistakeType) => MISTAKE_TYPES.indexOf(t);
  const rows = [...byType]
    .map(([type, b]) => ({ type, label: MISTAKE_LABEL[type], marks: b.marks, parts: b.parts, share: tagged ? b.marks / tagged : 0 }))
    .sort((x, y) => y.marks - x.marks || y.parts - x.parts || order(x.type) - order(y.type));
  return { rows, untagged, lost: tagged + untagged.marks, worst: rows[0]?.type ?? null };
}
