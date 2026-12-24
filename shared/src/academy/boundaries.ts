/**
 * What grade a past paper's mark was worth, from the exam boards' own
 * published figures (D-096).
 *
 * Boards award a grade for the whole A-level only. The figures for a single
 * paper are "notional": a guide to how hard that paper was, not a grade. So
 * the app says "A standard", and shows it only when the whole paper was marked.
 *
 * Read on 24 December 2026 from:
 * - AQA, subject and component grade boundaries, A-level, June 2022 to 2026
 * - Pearson, notional component grade boundaries, GCE, June 2022 to 2026
 * - OCR, AS and A Level grade boundaries, June 2022 to 2026
 * Tests check each AQA and Edexcel series against the board's subject total.
 */
import { attemptTotal, type AttemptView, type PaperView } from "./papers";

export const GRADES = ["A*", "A", "B", "C", "D", "E"] as const;
export type Grade = (typeof GRADES)[number];
/** Lowest mark for A*, A, B, C, D and E. */
type Row = readonly [number, number, number, number, number, number];

export const BOUNDARIES: Record<string, Record<string, Record<string, Row>>> = {
  "aqa-7357": {
    "2022": { P1: [71, 53, 42, 32, 22, 12], P2: [73, 56, 45, 35, 25, 15], P3: [76, 62, 50, 38, 26, 15] },
    "2023": { P1: [82, 65, 52, 39, 27, 15], P2: [80, 62, 50, 38, 27, 16], P3: [86, 74, 60, 46, 32, 18] },
    "2024": { P1: [87, 75, 61, 48, 35, 22], P2: [84, 70, 58, 47, 36, 25], P3: [88, 77, 64, 51, 38, 26] },
    "2025": { P1: [87, 74, 61, 48, 35, 22], P2: [86, 73, 61, 49, 37, 25], P3: [87, 74, 61, 48, 36, 24] },
    "2026": { P1: [86, 71, 58, 46, 34, 22], P2: [86, 72, 59, 46, 34, 22], P3: [88, 76, 64, 52, 40, 28] },
  },
  "edexcel-9fm0": {
    "2022": { CP1: [61, 51, 41, 31, 21, 12], CP2: [60, 50, 40, 30, 21, 12], FM1: [58, 48, 38, 28, 19, 10], FM2: [58, 48, 38, 29, 20, 11] },
    "2023": { CP1: [51, 43, 35, 28, 21, 14], CP2: [56, 46, 38, 31, 24, 17], FM1: [58, 48, 40, 32, 24, 17], FM2: [67, 56, 47, 38, 29, 20] },
    "2024": { CP1: [67, 60, 51, 42, 33, 25], CP2: [63, 56, 48, 40, 32, 25], FM1: [68, 61, 51, 41, 31, 22], FM2: [56, 48, 40, 32, 24, 17] },
    "2025": { CP1: [62, 53, 45, 37, 29, 21], CP2: [70, 61, 52, 43, 34, 26], FM1: [72, 68, 57, 46, 35, 25], FM2: [58, 51, 43, 35, 27, 19] },
    "2026": { CP1: [67, 60, 51, 42, 33, 25], CP2: [69, 62, 53, 44, 35, 26], FM1: [68, 62, 52, 43, 34, 25], FM2: [60, 52, 43, 35, 27, 19] },
  },
  "ocr-h446": {
    "2022": { P1: [100, 86, 71, 56, 41, 27], P2: [109, 95, 78, 61, 44, 27] },
    "2023": { P1: [103, 91, 75, 60, 45, 30], P2: [120, 105, 88, 69, 51, 33] },
    "2024": { P1: [115, 101, 85, 69, 53, 37], P2: [114, 99, 83, 66, 49, 33] },
    "2025": { P1: [112, 99, 84, 69, 54, 40], P2: [116, 101, 85, 70, 54, 39] },
    "2026": { P1: [112, 99, 84, 69, 55, 41], P2: [114, 99, 83, 68, 52, 37] },
  },
};

/** The year of a summer series as Dan types it: "June 2023", "Jun 23", "2023". Null for a mock, a sample or an autumn paper. */
export function summerYear(series: string): string | null {
  const m = /^(?:(?:june?|summer)\s+)?(?:20)?(\d{2})(?:\s+(?:june?|summer))?$/i.exec(series.trim());
  // A bare "23" is too little to go on.
  return m && series.trim().length > 2 ? `20${m[1]}` : null;
}

export interface PaperGrade {
  /** Null when the mark is below an E. */
  grade: Grade | null;
  /** The next grade up and the marks still needed for it, or null at A*. */
  next: { grade: Grade; marks: number } | null;
  year: string;
}

/**
 * The standard one sitting reached. Null when it can't be said honestly: some
 * parts skipped or not marked, the mapping doesn't add up to the whole paper,
 * or no published figures for the series.
 */
export function paperGrade(paper: PaperView, attempt: AttemptView, fullMarks: number | undefined): PaperGrade | null {
  const total = attemptTotal(paper, attempt);
  const year = summerYear(paper.series);
  const row = year && BOUNDARIES[paper.subject]?.[year]?.[paper.component];
  if (!row || !total.fullyLogged || total.paperMarks !== fullMarks) return null;
  const i = row.findIndex((least) => total.scored >= least);
  const above = i === -1 ? GRADES.length - 1 : i - 1;
  return {
    grade: i === -1 ? null : GRADES[i]!,
    next: above < 0 ? null : { grade: GRADES[above]!, marks: row[above]! - total.scored },
    year,
  };
}
