/**
 * A skill's notebook (D-085): sections and pages Dan makes and arranges
 * himself. Pages are plain text with a little Markdown, and [[Page name]]
 * links them together. A link is found by its name, so it can be written
 * before its page exists.
 */
import { PICTURE_SIZES, type PictureSize } from "./pictures";
import type { Skill } from "./skills";

export const MAX_SECTION = 60;
export const MAX_PAGE_TITLE = 120;
/** The same room as an Athena note: about 9,000 words. */
export const MAX_PAGE_TEXT = 50_000;

export interface SectionBody { /** Whose notebook it is in. */ skill: Skill; name: string; /** Lowest first. */ order: number }
export interface PageBody { skill: Skill; title: string; text: string; /** Null, or a section since deleted, is "No section". */ section: string | null; /** The logged game it is about. */ game: string | null }
export interface NoteSection extends SectionBody { id: string }
export interface Page extends PageBody { id: string; at: number; savedAt: number }

/** The IDs are fixed, so add new sections at the end and never change `book`. `first` names one added later that still shows at the top. */
const start = (skill: Skill, book: number, names: string[], first?: string): NoteSection[] =>
  names.map((name, i) => ({ id: `00000000-0000-7000-8000-0000000c${String(book).padStart(2, "0")}${String(i + 1).padStart(2, "0")}`, skill, name, order: name === first ? 5 : (i + 1) * 10 }));
/** What each notebook opens with. Dan can rename, move or delete any of them. */
export const START_SECTIONS: Record<Skill, readonly NoteSection[]> = {
  chess: start("chess", 0, ["Roadmap", "Openings", "Middlegames", "Endgames", "Tactics and patterns", "Repertoire", "Game reviews"]),
  piano: start("piano", 1, ["Pieces", "Technique", "Theory", "Ideas", "Roadmap"], "Roadmap"),
  electronics: start("electronics", 2, ["Projects", "Components", "Circuits", "Code", "Roadmap"], "Roadmap"),
  speaking: start("speaking", 3, ["Roadmap", "Stories", "Answers and talks", "Practice"]),
  philosophy: start("philosophy", 4, ["Roadmap", "How to think", "Big questions", "Great books", "Thought experiments", "My thinking"]),
};
export const REVIEWS = START_SECTIONS.chess[6]!.id;

/** Names match whatever their capitals, spacing or accents. */
export const nameKey = (name: string) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘]/g, "'").replace(/\s+/g, " ").trim().toLowerCase();

const LINK = /\[\[([^[\]\n|]+)(?:\|([^[\]\n]+))?\]\]/g;
/** The page names a text links to, as written, each once. */
export function linksIn(text: string): string[] {
  const seen = new Map<string, string>();
  for (const m of text.matchAll(LINK)) { const name = m[1]!.trim(); if (name && !seen.has(nameKey(name))) seen.set(nameKey(name), name); }
  return [...seen.values()];
}
export const pageNamed = (pages: readonly Page[], name: string): Page | undefined => pages.find((p) => nameKey(p.title) === nameKey(name));
/** Pages that link to this one. */
export const linkedFrom = (pages: readonly Page[], page: Pick<Page, "id" | "title">): Page[] =>
  page.title.trim() ? pages.filter((p) => p.id !== page.id && linksIn(p.text).some((n) => nameKey(n) === nameKey(page.title))) : [];
/** Points every link to a page at its new name, keeping any words shown in its place. */
export const renameLinks = (text: string, from: string, to: string): string =>
  text.replace(LINK, (all, name: string, shown?: string) => (nameKey(name) === nameKey(from) ? `[[${to}${shown ? `|${shown}` : ""}]]` : all));
/** A name that can stand inside [[ ]]. */
export const linkable = (title: string) => title.replace(/[[\]|\n]/g, " ").replace(/\s+/g, " ").trim();

/** The unfinished link before the caret, as in "see [[ital", or null. */
export function linkBeing(text: string, caret: number): { from: number; typed: string } | null {
  const m = /\[\[([^[\]\n|]*)$/.exec(text.slice(0, caret));
  return m ? { from: m.index, typed: m[1]! } : null;
}

export function searchPages(pages: readonly Page[], query: string): Page[] {
  const words = nameKey(query).split(" ").filter(Boolean);
  if (!words.length) return [...pages];
  return pages.filter((p) => { const all = nameKey(`${p.title} ${p.text}`); return words.every((w) => all.includes(w)); })
    .sort((a, b) => Number(words.every((w) => nameKey(b.title).includes(w))) - Number(words.every((w) => nameKey(a.title).includes(w))));
}

/* ---------- Reading a page: a small, safe part of Markdown ---------- */

/** A stretch of a line. `from` to `to` is all of it as typed; `a` to `b` is the part that shows. */
export type Inline = { from: number; to: number; a: number; b: number; text: string } & ({ kind: "text" | "bold" | "italic" } | { kind: "page" | "url"; dest: string } | { kind: "picture"; id: string; size: PictureSize });

const INLINE = /\[\[([^[\]\n|]+)(?:\|([^[\]\n]+))?\]\]|\[([^[\]\n]+)\]\((https?:\/\/[^\s()]+(?:\([^\s()]*\)[^\s()]*)*)\)|\*\*(\S(?:[^\n]*?\S)?)\*\*|\*([^\s*](?:[^*\n]*[^\s*])?)\*|(https?:\/\/[^\s<>]*[^\s<>.,;:!?)\]'"])|!\[([^[\]\n]*)\]\(picture:([0-9a-f-]{36})\)/g;
export function inline(line: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  const plain = (to: number) => { if (to > at) out.push({ kind: "text", from: at, to, a: at, b: to, text: line.slice(at, to) }); };
  for (const m of line.matchAll(INLINE)) {
    const from = m.index, to = from + m[0].length;
    plain(from);
    const shows = (before: number, after: number) => ({ from, to, a: from + before, b: to - after, text: line.slice(from + before, to - after) });
    if (m[1] !== undefined) out.push({ kind: "page", dest: m[1].trim(), ...shows(m[2] === undefined ? 2 : m[1].length + 3, 2) });
    else if (m[4] !== undefined) out.push({ kind: "url", dest: m[4], ...shows(1, m[4].length + 3) });
    else if (m[5] !== undefined) out.push({ kind: "bold", ...shows(2, 2) });
    else if (m[6] !== undefined) out.push({ kind: "italic", ...shows(1, 1) });
    else if (m[7] !== undefined) out.push({ kind: "url", dest: m[7], ...shows(0, 0) });
    else out.push({ kind: "picture", id: m[9]!, size: PICTURE_SIZES.find((s) => s === m[8]!.trim().toLowerCase()) ?? "large", ...shows(0, 0) });
    at = to;
  }
  plain(line.length);
  return out;
}

export type LineKind = "blank" | "text" | "heading" | "quote" | "bullet" | "number" | "tick" | "rule" | "progress" | "table";
/** What a line is. Its first `mark` characters say so, and the rest is its words. */
export interface Line { kind: LineKind; mark: number; /** For a heading. */ level?: number; /** For a tick box. */ done?: boolean; /** For a table's first line. */ head?: boolean }

const MOVE = /^\d+\.(\.\.)?\s*(O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8])/;
const DIVIDER = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;

/** One line by itself. Chess moves such as "1. e4 e5" can start a line and stay as typed, not a numbered list. */
export function lineOf(line: string): Line {
  const t = line.trim();
  let m: RegExpExecArray | null;
  if (!t) return { kind: "blank", mark: 0 };
  if ((m = /^\s*(#{1,3})\s+(?=\S)/.exec(line))) return { kind: "heading", mark: m[0].length, level: m[1]!.length };
  if (t === "{progress}") return { kind: "progress", mark: 0 };
  if (/^(-{3,}|\*{3,})$/.test(t)) return { kind: "rule", mark: 0 };
  if ((m = /^\s*[-*]\s+\[([ xX])\]\s+/.exec(line))) return { kind: "tick", mark: m[0].length, done: m[1] !== " " };
  if ((m = /^\s*[-*•]\s+/.exec(line))) return { kind: "bullet", mark: m[0].length };
  if (!MOVE.test(t) && (m = /^\s*\d{1,3}[.)]\s+/.exec(line))) return { kind: "number", mark: m[0].length };
  if ((m = /^\s*>\s?/.exec(line))) return { kind: "quote", mark: m[0].length };
  return { kind: "text", mark: 0 };
}
/** Every line of a page. A table is the one thing that takes more than a line to know. */
export function linesOf(lines: readonly string[]): Line[] {
  const out: Line[] = [];
  const row = (i: number) => !!lines[i]?.trim().startsWith("|");
  for (let i = 0; i < lines.length; i++) {
    if (row(i) && DIVIDER.test(lines[i + 1]?.trim() ?? "")) {
      out.push({ kind: "table", mark: 0, head: true }, { kind: "table", mark: 0 });
      for (i += 2; row(i); i++) out.push({ kind: "table", mark: 0 });
      i--;
    } else out.push(lineOf(lines[i]!));
  }
  return out;
}
/** A table row's cells. The | inside [[Page|words]] is part of the link. */
export const cellsOf = (line: string): string[] => line.trim().replace(/^\||\|$/g, "").replace(/\[\[[^\]]*\]\]/g, (l) => l.replace("|", "\0")).split("|").map((c) => c.replace("\0", "|").trim());

const TICK = /^(\s*[-*]\s+\[)([ xX])\]\s+\S/;
export function ticksIn(text: string): { done: number; of: number } {
  const marks = text.split("\n").map((l) => TICK.exec(l)?.[2]).filter((m) => m !== undefined);
  return { done: marks.filter((m) => m !== " ").length, of: marks.length };
}

/** What Enter does at the end of a list item, a tick box or a highlight: the mark the next line starts with, "" to end the list, or null for a plain new line. */
export function nextMark(line: string): string | null {
  const { kind, mark } = lineOf(line);
  if (kind !== "bullet" && kind !== "number" && kind !== "tick" && kind !== "quote") return null;
  if (!line.slice(mark).trim()) return "";
  const start = line.slice(0, mark);
  if (kind === "tick") return start.replace(/\[.\]/, "[ ]");
  return kind === "number" ? start.replace(/\d+/, (n) => String(Number(n) + 1)) : start;
}

/** A Markdown file as a page: its name is the title, and "section:" between --- lines at the top says where it goes. */
export function pageFromFile(name: string, content: string): { title: string; section: string; text: string } {
  const clean = content.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const front = /^---\n([\s\S]*?)\n---\n?/.exec(clean);
  const section = /^section:\s*(.+)$/im.exec(front?.[1] ?? "")?.[1]?.replace(/^["']|["']$/g, "") ?? "";
  return { title: linkable(name.replace(/\.(md|markdown|txt)$/i, "")).slice(0, MAX_PAGE_TITLE).trim(), section: section.trim().slice(0, MAX_SECTION).trim(), text: (front ? clean.slice(front[0].length) : clean).trim() };
}
