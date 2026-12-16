/**
 * Dan's subjects (D-022). Subjects and their topics ship with the app (D-050):
 * Dan does not invent topics. Topic lists are added in the order of D-022.
 */
import { AQA_MATHS_7357 } from "./spec-aqa-7357";

export interface SubjectSpec {
  id: string;
  name: string;
  fullName: string;
  /** Exam components, e.g. P1, and which sections (first letter of a code) each can examine. */
  components: Record<string, { name: string; /** Marks on the whole paper, if fixed. */ marks?: number; sections: string }>;
  sections: Record<string, string>;
  /** [code, short title] */
  topics: readonly (readonly [string, string])[];
}

export const SUBJECTS: readonly SubjectSpec[] = [AQA_MATHS_7357];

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
  return !!c && known && c.sections.includes(code[0]!);
}
