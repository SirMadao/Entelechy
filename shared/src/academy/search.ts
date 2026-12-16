/**
 * Mapping a paper by typing (R9; Dan prefers topic words to codes).
 *
 * A line is "<part> <marks> <topic>[+<topic>]", for example
 * "2 5 integration by parts" or "3b 4 H5+E6". The topic can be a code or a
 * few words; only topics the component can examine are offered.
 */
import { PART_LABEL } from "../records";
import { sectionOf, topicOnComponent, type SubjectSpec } from "./subjects";

export interface TopicMatch {
  code: string;
  title: string;
}

export function searchTopics(spec: SubjectSpec, component: string, query: string, limit = 6): TopicMatch[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const words = q.split(/\s+/).map((w) => w.replace(/[^a-z0-9]/g, "")).filter(Boolean);
  return spec.topics
    .filter(([code]) => topicOnComponent(spec, component, code))
    .map(([code, title, extra]) => {
      const c = code.toLowerCase();
      const section = (spec.sections[sectionOf(spec, code)] ?? "").toLowerCase();
      const hay = `${title} ${section}`.toLowerCase();
      const words2 = (extra ?? "").toLowerCase();
      let score = 0;
      if (c === q) score = 100;
      else if (c.startsWith(q)) score = 50;
      for (const w of words) {
        if (hay.includes(w)) score += 10;
        if (new RegExp(`\\b${w}`).test(hay)) score += 5;
        // A word that names the whole section ("vectors") favours that section.
        if (section.includes(w)) score += 4;
        // Extra search words count, but less than the title.
        else if (!hay.includes(w) && new RegExp(`\\b${w}`).test(words2)) score += 8;
      }
      return { score, code, title };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score || (a.code < b.code ? -1 : 1))
    .slice(0, limit)
    .map(({ code, title }) => ({ code, title }));
}

export interface ParsedLine {
  label: string;
  marks: number;
  /** Topic texts, split on "+" (at most two are allowed). */
  topicTexts: string[];
}

export function parseLine(line: string): ParsedLine {
  const tok = line.trim().split(/\s+/);
  // "1(a)", "1a" and "1.a" are the same part.
  const label = (tok[0] ?? "").toLowerCase().replace(/[().]/g, "");
  const marks = Number(tok[1]);
  const rest = tok.slice(2).join(" ");
  return { label, marks, topicTexts: rest ? rest.split("+").map((s) => s.trim()).filter(Boolean) : [] };
}

/** A part label for display: "1a" → "1(a)", "3bii" → "3(b)(ii)". */
export function showLabel(label: string): string {
  const m = /^(\d+)([a-z])?(i{1,3}|iv|vi{0,3}|ix|x)?$/.exec(label);
  if (!m) return label;
  return `${m[1]}${m[2] ? `(${m[2]})` : ""}${m[3] ? `(${m[3]})` : ""}`;
}

/** The question number of a part label: "3bii" → "3". */
export const questionOf = (label: string) => /^\d+/.exec(label)?.[0] ?? label;

export interface PartDraft {
  label: string;
  marks: number;
  topics: string[];
}

export type LineResult = { ok: true; part: PartDraft } | { ok: false; problem: string };

/**
 * Turns one typed line into a part. A code is used as typed; words take the
 * best match. A part with no topic inherits the topic of an earlier part of
 * the same question ("3b 4" after "3a 2 vectors").
 */
export function resolveLine(spec: SubjectSpec, component: string, line: string, earlier: readonly PartDraft[], pick = 0): LineResult {
  const p = parseLine(line);
  if (!PART_LABEL.test(p.label)) return { ok: false, problem: "Start with the part, for example: 3b 4 integration by parts" };
  if (!Number.isInteger(p.marks) || p.marks < 1 || p.marks > 40) {
    return { ok: false, problem: "Marks must be a whole number after the part, for example: 3b 4 H5" };
  }
  if (earlier.some((x) => x.label === p.label)) return { ok: false, problem: `Part ${p.label} is already in the list` };
  let topics: string[];
  if (p.topicTexts.length === 0) {
    const prev = [...earlier].reverse().find((x) => questionOf(x.label) === questionOf(p.label));
    if (!prev) return { ok: false, problem: `Add a topic for the first part of question ${questionOf(p.label)}` };
    topics = [...prev.topics];
  } else {
    if (p.topicTexts.length > 2) return { ok: false, problem: "At most two topics per part (D-028)" };
    const found: string[] = [];
    for (const [i, text] of p.topicTexts.entries()) {
      const upper = text.toUpperCase();
      if (topicOnComponent(spec, component, upper)) {
        found.push(upper);
        continue;
      }
      const matches = searchTopics(spec, component, text);
      const last = i === p.topicTexts.length - 1;
      const m = matches[last ? Math.min(pick, matches.length - 1) : 0];
      if (!m) return { ok: false, problem: `No topic matches "${text}". Try other words or a code such as H5` };
      found.push(m.code);
    }
    topics = [...new Set(found)];
  }
  return { ok: true, part: { label: p.label, marks: p.marks, topics } };
}
