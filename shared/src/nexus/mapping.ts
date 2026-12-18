/**
 * Nexus drafts a new paper's topic mapping (D-027). Dan pastes the paper's
 * questions or picks its PDF; the paper is a public document, so it may be
 * sent (R5). Nexus returns one row per question part with up to two topic
 * codes from that paper's specification list, and the draft opens in the
 * existing "Map a new paper" grid for Dan to check once before saving.
 */
import { PART_LABEL } from "../records";
import { splitLabel, topicsText, type MapRow } from "../academy/mapping";
import { topicOnComponent, type SubjectSpec } from "../academy/subjects";

export const MAPPING_SYSTEM = `You map A-level exam papers to specification topics for Entelechy.
For every question part, give its label (question number then letters or roman numerals, lower case, no brackets: 1, 2a, 3bii), its marks, and the one topic code from the list that the part mainly tests. Give a second code only when the part clearly tests two topics equally.
Use only codes from the list. Include every part that carries marks, in paper order. Call map_paper once with the whole paper.`;

export const MAPPING_TOOL = {
  name: "map_paper",
  description: "The topic mapping of the whole paper, one entry per question part.",
  input_schema: {
    type: "object",
    properties: {
      parts: {
        type: "array",
        items: {
          type: "object",
          properties: { label: { type: "string" }, marks: { type: "integer" }, topics: { type: "array", items: { type: "string" } } },
          required: ["label", "marks", "topics"],
          additionalProperties: false,
        },
      },
    },
    required: ["parts"],
    additionalProperties: false,
  },
  strict: true,
} as const;

/** The topic list sent with the paper: only topics this component can examine. Public specification content. */
export function topicListFor(spec: SubjectSpec, component: string): string {
  return spec.topics
    .filter(([code]) => topicOnComponent(spec, component, code))
    .map(([code, title]) => `${code}: ${title}`)
    .join("\n");
}

export const MAX_PAPER_TEXT = 60_000;
/** About 30 pages of a scanned paper; larger files pass the 100,000-token limit on one request. */
export const MAX_PDF_BYTES = 8 * 1024 * 1024;

export interface MappingDraft {
  rows: MapRow[];
  /** Parts Nexus returned that could not be used, in plain words. */
  problems: string[];
}

/** Turns the model's map_paper input into grid rows. Unknown codes are dropped and the row left for Dan to map. */
export function mappingFromTool(input: unknown, spec: SubjectSpec, component: string): MappingDraft {
  const rows: MapRow[] = [];
  const problems: string[] = [];
  const parts = typeof input === "object" && input !== null ? (input as { parts?: unknown }).parts : undefined;
  if (!Array.isArray(parts)) return { rows, problems: ["Nexus did not return a mapping."] };
  const seen = new Set<string>();
  for (const p of parts.slice(0, 80)) {
    if (typeof p !== "object" || p === null) continue;
    const { label: rawLabel, marks, topics } = p as { label?: unknown; marks?: unknown; topics?: unknown };
    const label = String(rawLabel ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!PART_LABEL.test(label) || seen.has(label)) {
      problems.push(`Skipped a part labelled "${String(rawLabel ?? "")}".`);
      continue;
    }
    seen.add(label);
    const okMarks = Number.isInteger(marks) && (marks as number) >= 1 && (marks as number) <= 40;
    const codes = (Array.isArray(topics) ? topics : [])
      .map((t) => spec.topics.find(([c]) => c.toLowerCase() === String(t).trim().toLowerCase())?.[0])
      .filter((c): c is string => !!c && topicOnComponent(spec, component, c));
    const unique = [...new Set(codes)].slice(0, 2);
    if (unique.length === 0) problems.push(`${label}: no topic from this paper's list; map it yourself.`);
    if (!okMarks) problems.push(`${label}: marks look wrong; check them.`);
    const { q, part } = splitLabel(label);
    rows.push({ key: `nexus-${label}`, q, part, marks: okMarks ? String(marks) : "", text: unique.length ? topicsText(spec, unique) : "", topics: unique });
  }
  return { rows, problems };
}
