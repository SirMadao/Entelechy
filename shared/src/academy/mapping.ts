/**
 * The "Map a new paper" grid (design/v1/mapping): one row per question part,
 * each with question, part, marks and topic words. A row is mapped once its
 * topic words are turned into spec codes (Tab or Enter on a suggestion).
 * Typing a whole row, "2b 5 integration by parts", fills the fields.
 */
import { PART_LABEL, type PaperPart } from "../records";
import { parseLine, searchTopics } from "./search";
import { topicOnComponent, topicTitle, type SubjectSpec } from "./subjects";

export interface MapRow {
  key: string;
  q: string;
  part: string;
  marks: string;
  /** What Dan typed, or the chosen topics' titles. */
  text: string;
  /** Chosen spec codes (one or two). Empty = not mapped yet. */
  topics: string[];
}

export const rowLabel = (r: Pick<MapRow, "q" | "part">) => `${r.q}${r.part}`.toLowerCase().replace(/[^a-z0-9]/g, "");
export const isBlank = (r: MapRow) => !r.q.trim() && !r.part.trim() && !r.marks.trim() && !r.text.trim();

export function splitLabel(label: string): { q: string; part: string } {
  const m = /^(\d+)(.*)$/.exec(label);
  return m ? { q: m[1]!, part: m[2]! } : { q: label, part: "" };
}

export const topicsText = (spec: SubjectSpec, codes: readonly string[]) => codes.map((c) => topicTitle(spec, c) ?? c).join(" + ");

/** A row's topic words read as codes, when every "+" segment is a code on this paper ("H5", "h5+e6"). */
export function codesIn(spec: SubjectSpec, component: string, text: string): string[] | null {
  const segs = text.split("+").map((s) => s.trim().toUpperCase()).filter(Boolean);
  if (!segs.length || segs.length > 2 || !segs.every((s) => topicOnComponent(spec, component, s))) return null;
  return [...new Set(segs)];
}

/** The words being typed for the last topic in a row ("h5+integ" → "integ"). */
export const typingWords = (text: string) => text.split("+").pop()!.trim();

/** Chooses `code` for the words being typed; earlier "+" topics keep their code or best match. */
export function acceptTopic(spec: SubjectSpec, component: string, text: string, code: string): { text: string; topics: string[] } {
  const segs = text.split("+").map((s) => s.trim()).filter(Boolean);
  const earlier = segs.slice(0, -1).slice(-1); // at most one earlier topic (two per part, D-028)
  const topics: string[] = [];
  for (const s of earlier) {
    const c = topicOnComponent(spec, component, s.toUpperCase()) ? s.toUpperCase() : searchTopics(spec, component, s, 1)[0]?.code;
    if (c) topics.push(c);
  }
  topics.push(code);
  const unique = [...new Set(topics)];
  return { text: topicsText(spec, unique), topics: unique };
}

/**
 * Whether a typed value looks like a whole row: "2 5 integration", "1(a) 3 surds".
 * While typing, the marks only count once a space follows them ("2 1" may become
 * "2 12"); `final` (Enter) accepts "2b 5" as it stands.
 */
export const looksLikeLine = (v: string, final = false) => (final ? /^\s*\d{1,2}[a-z()]*\s+\d{1,2}(\s|$)/i : /^\s*\d{1,2}[a-z()]*\s+\d{1,2}\s/i).test(v);

/** Fills a row from a whole typed line. A part with no topic takes the topic of an earlier part of the same question. */
export function rowFromLine(spec: SubjectSpec, component: string, line: string, others: readonly MapRow[]): Omit<MapRow, "key"> {
  const p = parseLine(line);
  const { q, part } = splitLabel(p.label);
  const marks = Number.isFinite(p.marks) ? String(p.marks) : "";
  const text = p.topicTexts.join(" + ");
  if (!text) {
    const prev = [...others].reverse().find((r) => r.q === q && r.topics.length);
    if (prev) return { q, part, marks, text: prev.text, topics: [...prev.topics] };
    return { q, part, marks, text: "", topics: [] };
  }
  const codes = codesIn(spec, component, text);
  return codes ? { q, part, marks, text: topicsText(spec, codes), topics: codes } : { q, part, marks, text, topics: [] };
}

/** What is wrong with a row, if anything (not counting "not mapped yet"). */
export function rowProblem(spec: SubjectSpec, component: string, row: MapRow, rows: readonly MapRow[]): string | null {
  const label = rowLabel(row);
  if (!row.q.trim()) return "Add the question number";
  if (!PART_LABEL.test(label)) return "Part should look like a, b or bii";
  if (rows.some((r) => r !== row && !isBlank(r) && rowLabel(r) === label)) return `Part ${label} is listed twice`;
  const m = Number(row.marks);
  if (!/^\d+$/.test(row.marks.trim()) || m < 1 || m > 40) return "Marks must be a whole number from 1 to 40";
  if (row.topics.some((t) => !topicOnComponent(spec, component, t))) return "Topic isn't on this paper";
  return null;
}

/** The parts to save, or null if any row has a problem or isn't mapped. */
export function partsOf(spec: SubjectSpec, component: string, rows: readonly MapRow[]): PaperPart[] | null {
  const live = rows.filter((r) => !isBlank(r));
  if (!live.length) return null;
  if (live.some((r) => !r.topics.length || rowProblem(spec, component, r, rows))) return null;
  return live.map((r) => ({ label: rowLabel(r), marks: Number(r.marks), topics: [...r.topics] }));
}
