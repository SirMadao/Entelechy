/**
 * One-off import of Dan's revision Sheet (D-018). Dan downloads one subject
 * tab as CSV; each row with a "Last Reviewed" date becomes a revision tick on
 * the matching spec topic(s). Nothing else in the Sheet (difficulty, notes,
 * review counts) is imported.
 *
 * The Sheet's rows are Dan's own wording and do not line up one-to-one with
 * the spec topics, so each row is matched by its words, helped by its "Ref"
 * section. Dan sees every match before anything is saved and can change it.
 */
import { sectionOf, type SubjectSpec, SUBJECTS } from "./subjects";

export interface SheetRow {
  /** 1-based line in the CSV, for display. */
  line: number;
  ref: string;
  title: string;
  /** London day "YYYY-MM-DD", or null when never reviewed. */
  last: string | null;
}

export interface SheetRead {
  subjectId: string | null;
  rows: SheetRow[];
  problem?: string;
}

/** Splits CSV text into rows of cells (RFC 4180 quoting). */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** "27/8/26" or "27/08/2026" → "2026-08-27"; anything else → null. */
export function parseSheetDate(s: string): string | null {
  const m = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\s*$/.exec(s);
  if (!m) return null;
  const d = Number(m[1]), mo = Number(m[2]);
  const y = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const iso = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const t = new Date(`${iso}T00:00:00Z`);
  return t.getUTCFullYear() === y && t.getUTCMonth() + 1 === mo && t.getUTCDate() === d ? iso : null;
}

/** The subject a tab belongs to, from its specification code in the title. */
function subjectFromText(text: string): string | null {
  if (/7357/.test(text)) return "aqa-7357";
  if (/9FM0/i.test(text)) return "edexcel-9fm0";
  if (/H446/i.test(text)) return "ocr-h446";
  return null;
}

export function readSheet(csv: string): SheetRead {
  return readCells(parseCsv(csv));
}

/**
 * Reads a file holding one tab, or several tabs one after another (each
 * starting with its title row naming the specification).
 */
export function readSheets(csv: string): SheetRead[] {
  const cells = parseCsv(csv);
  const starts = cells
    .map((r, i) => (subjectFromText(r.join(" ")) && !r.some((c) => parseSheetDate(c)) ? i : -1))
    .filter((i) => i !== -1);
  if (starts.length <= 1) return [readCells(cells)];
  return starts.map((from, k) => readCells(cells.slice(from, starts[k + 1] ?? cells.length)));
}

function readCells(cells: string[][]): SheetRead {
  const subjectId = subjectFromText(cells.slice(0, 4).map((r) => r.join(" ")).join(" "));
  const header = cells.findIndex((r) => r.some((c) => c.trim() === "Topic") && r.some((c) => /^last reviewed/i.test(c.trim())));
  if (header === -1) return { subjectId, rows: [], problem: "No header row with “Topic” and “Last Reviewed” was found." };
  const h = cells[header]!.map((c) => c.trim().toLowerCase());
  const refCol = h.indexOf("ref");
  const topicCol = h.indexOf("topic");
  const lastCol = h.findIndex((c) => c.startsWith("last reviewed"));
  const rows: SheetRow[] = [];
  cells.slice(header + 1).forEach((r, i) => {
    const title = (r[topicCol] ?? "").trim();
    if (!title) return; // section headings have no topic cell
    rows.push({ line: header + i + 2, ref: refCol === -1 ? "" : (r[refCol] ?? "").trim(), title, last: parseSheetDate(r[lastCol] ?? "") });
  });
  return { subjectId, rows };
}

const STOP = new Set(["and", "of", "the", "in", "a", "an", "to", "for", "with", "by", "using", "from", "on", "as", "its", "incl", "including", "form", "x", "n", "1d", "2d", "3d", "vs", "given"]);
const SYNONYMS: Record<string, string> = {
  impact: "collision", impacts: "collision", collisions: "collision",
  logs: "logarithm", log: "logarithm", logarithms: "logarithm",
  des: "differential", de: "differential",
  epe: "elastic", hooke: "hooke", pmcc: "correlation",
  trigonometric: "trig", trigonometry: "trig",
  indices: "index", exponents: "index",
  suvat: "acceleration",
};

/** Words reduced to a rough stem so "integrating" meets "integration". */
export function stems(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/[\s-]+/)
    .filter((w) => w && !STOP.has(w))
    .map((w) => SYNONYMS[w] ?? w)
    .map((w) => (w.length > 6 ? w.slice(0, 6) : w.replace(/s$/, "")));
}

/** The section a Sheet "Ref" points at, if it names one of the spec's sections. */
function refSection(spec: SubjectSpec, ref: string): string | null {
  if (!ref) return null;
  if (spec.topics.some((t) => t[0] === ref)) return sectionOf(spec, ref);
  if (spec.sections[ref]) return ref;
  const dashed = ref.replace(/^(FM\d)\.(\d)$/, "$1-$2"); // Sheet "FM1.4" → section "FM1-4"
  return spec.sections[dashed] ? dashed : null;
}

/**
 * Rows of Dan's Sheet that word matching gets wrong or only half right
 * (checked by hand against his tabs, 16 December 2026). Keyed by subject,
 * then the row's topic text with case and punctuation ignored.
 */
const OVERRIDES: Record<string, Record<string, string[]>> = {
  "aqa-7357": {
    "indices and algebraic expressions": ["B1"],
    "modulus function and graphs": ["B7"],
    "parametric equations conversion to cartesian modelling": ["C3", "C4"],
    "proving trig identities": ["E8"],
    "trig in context modelling": ["E9"],
    "exponential functions and ex": ["F1", "F2"],
    "logarithms and the laws of logs": ["F3", "F4"],
    "differentiation from first principles": ["G1"],
    "derivatives of xn ekx akx sin kx cos kx ln x": ["G2"],
    "connected rates of change forming differential equations": ["G4", "G6"],
    "integrating xn ekx 1 x sin kx cos kx": ["H1", "H2"],
    "vectors in 2d and 3d magnitude direction arithmetic": ["J1", "J2", "J3"],
    "position vectors distances and geometric problems": ["J4", "J5"],
    "discrete distributions and the binomial distribution": ["N1"],
    "normal approximation to binomial choosing a model": ["N3"],
    "constant acceleration suvat": ["Q1", "Q3"],
    "variable acceleration using calculus": ["Q4"],
    "motion in 2d using vectors": ["Q3", "Q4"],
    "forces and newton s laws": ["R1", "R2", "R3", "R4"],
    "resolving forces and inclined planes": ["R5"],
    "rigid bodies in equilibrium ladders rods tilting": ["S1"],
  },
  "edexcel-9fm0": {
    "complex arithmetic and solving polynomials with complex roots": ["CP2.1", "CP2.2", "CP2.3"],
    "argand diagrams and modulus argument form": ["CP2.4", "CP2.5", "CP2.6"],
    "exponential form and de moivre s theorem": ["CP2.8", "CP2.9"],
    "matrix arithmetic and determinants": ["CP3.1", "CP3.2", "CP3.5"],
    "linear transformations invariant points and lines": ["CP3.3", "CP3.4"],
    "three simultaneous equations and intersecting planes": ["CP3.7", "CP3.8"],
    "differentiating and integrating inverse trig and hyperbolic functions": ["CP5.5", "CP8.2"],
    "integration by trig and hyperbolic substitution": ["CP5.6", "CP8.5"],
    "polar curves and sketching": ["CP7.1", "CP7.2"],
    "second order des auxiliary equation complementary function": ["CP9.4", "CP9.6"],
    "second order des particular integrals boundary conditions": ["CP9.2", "CP9.5"],
    "simple harmonic motion and damped oscillations": ["CP9.7", "CP9.8"],
    "coupled first order systems and modelling": ["CP9.3", "CP9.9"],
    "momentum and impulse in 1d": ["FM1-1.1"],
    "elastic strings and springs hooke s law epe": ["FM1-3.1", "FM1-3.2"],
    "oblique impact with a smooth plane": ["FM1-5.1"],
    "oblique impact of smooth spheres": ["FM1-5.1"],
    "composite solids rigid bodies in equilibrium sliding and toppling": ["FM2-3.1", "FM2-3.2", "FM2-3.3"],
  },
};

/** Lower case, letters and digits only, single spaces: the key for OVERRIDES. */
export const plainKey = (text: string) =>
  text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();

/** Each topic's word stems, worked out once per subject: the Worker matches a whole Sheet at a time. */
const stemCache = new WeakMap<SubjectSpec, { code: string; own: Set<string> }[]>();
function topicStems(spec: SubjectSpec) {
  let list = stemCache.get(spec);
  if (!list) {
    list = spec.topics.map(([code, title, extra]) => ({ code, own: new Set(stems(`${title} ${extra ?? ""}`)) }));
    stemCache.set(spec, list);
  }
  return list;
}

/**
 * The spec topics a Sheet row is about: an exact code wins, then a known
 * override; otherwise the topics sharing the most words, with a nudge
 * towards the row's own section.
 */
export function matchRow(spec: SubjectSpec, row: Pick<SheetRow, "ref" | "title">): string[] {
  const words = new Set(stems(row.title));
  const section = refSection(spec, row.ref);
  const exact = spec.topics.filter((t) => t[0] === row.ref);
  if (exact.length) return exact.map((t) => t[0]);
  const fixed = OVERRIDES[spec.id]?.[plainKey(row.title)];
  if (fixed) return fixed;
  // A Ref this subject does not have means the row belongs to another
  // subject (or a stray table): never guess a topic for it.
  if (row.ref && !section) return [];
  const scored = topicStems(spec).map(({ code, own }) => {
    let shared = 0;
    for (const w of words) if (own.has(w)) shared++;
    const bonus = section && sectionOf(spec, code) === section ? 0.5 : 0;
    return { code, score: shared ? shared + bonus : 0 };
  });
  const best = Math.max(...scored.map((s) => s.score));
  if (best < 1) return [];
  return scored.filter((s) => s.score === best).map((s) => s.code);
}

export interface ImportItem {
  row: SheetRow;
  codes: string[];
}

export function planImport(spec: SubjectSpec, rows: readonly SheetRow[]): ImportItem[] {
  return rows.filter((r) => r.last).map((row) => ({ row, codes: matchRow(spec, row) }));
}

/**
 * The ticks to write: one per topic, on the latest date of the rows matched
 * to it, skipping topics already ticked on that day or later.
 */
export function ticksToWrite(items: readonly ImportItem[], already: Record<string, string>): { topic: string; on: string }[] {
  const latest: Record<string, string> = {};
  for (const { row, codes } of items) {
    for (const c of codes) if (row.last && (!latest[c] || row.last > latest[c]!)) latest[c] = row.last;
  }
  return Object.entries(latest)
    .filter(([c, on]) => !already[c] || already[c]! < on)
    .map(([topic, on]) => ({ topic, on }))
    .sort((a, b) => a.topic.localeCompare(b.topic, "en", { numeric: true }));
}

export const subjectById = (id: string | null) => (id ? SUBJECTS.find((s) => s.id === id) : undefined);
