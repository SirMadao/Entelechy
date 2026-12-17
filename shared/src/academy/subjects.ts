/**
 * Dan's subjects (D-022). Subjects and their topics ship with the app (D-050):
 * Dan does not invent topics. Topic lists are added in the order of D-022.
 */
import { AQA_MATHS_7357 } from "./spec-aqa-7357";
import { EDEXCEL_FM_9FM0 } from "./spec-edexcel-9fm0";
import { OCR_CS_H446 } from "./spec-ocr-h446";

export interface SubjectSpec {
  id: string;
  name: string;
  fullName: string;
  /** Exam components, e.g. P1, and which sections each can examine (letters, or a list of section IDs). */
  components: Record<string, { name: string; /** Marks on the whole paper, if fixed. */ marks?: number; sections: string | readonly string[] }>;
  sections: Record<string, string>;
  /**
   * Strands: groups of sections that cut across papers, e.g. AQA's Pure,
   * Statistics and Mechanics. Used by the Academy strand filter. A subject
   * whose papers already split its content (OCR's) has none.
   */
  strands?: Record<string, { name: string; sections: string | readonly string[] }>;
  /** The section a code belongs to. Default: its first letter (AQA's "H5" is in H). */
  sectionOf?: (code: string) => string;
  /** [code, short title, extra search words] */
  topics: readonly (readonly [string, string, string?])[];
}

export const SUBJECTS: readonly SubjectSpec[] = [AQA_MATHS_7357, EDEXCEL_FM_9FM0, OCR_CS_H446];

export const sectionOf = (spec: SubjectSpec, code: string) => (spec.sectionOf ? spec.sectionOf(code) : code[0]!);

export function subject(id: string): SubjectSpec | undefined {
  return SUBJECTS.find((s) => s.id === id);
}

export function topicTitle(spec: SubjectSpec, code: string): string | undefined {
  return spec.topics.find((t) => t[0] === code)?.[1];
}

/** Whether a topic can appear on a component (by its section letter). */
export function topicOnComponent(spec: SubjectSpec, component: string, code: string): boolean {
  const c = spec.components[component];
  const known = spec.topics.some((t) => t[0] === code);
  return !!c && known && (c.sections as readonly string[] | string).includes(sectionOf(spec, code));
}

/** Whether a topic is in a strand. No strand (null) means every topic. */
export function topicInStrand(spec: SubjectSpec, strand: string | null, code: string): boolean {
  if (strand === null) return true;
  const st = spec.strands?.[strand];
  return !!st && (st.sections as readonly string[] | string).includes(sectionOf(spec, code));
}
