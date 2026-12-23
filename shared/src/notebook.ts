/**
 * A skill's notebook (D-085): sections and pages Dan makes and arranges
 * himself. Pages are plain text with a little Markdown, and [[Page name]]
 * links them together. A link is found by its name, so it can be written
 * before its page exists.
 */
import type { Skill } from "./skills";

export const MAX_SECTION = 60;
export const MAX_PAGE_TITLE = 120;
/** The same room as an Athena note: about 9,000 words. */
export const MAX_PAGE_TEXT = 50_000;

export interface SectionBody { /** Whose notebook it is in. */ skill: Skill; name: string; /** Lowest first. */ order: number }
export interface PageBody { skill: Skill; title: string; text: string; /** Null, or a section since deleted, is "No section". */ section: string | null; /** The logged game it is about. */ game: string | null }
export interface NoteSection extends SectionBody { id: string }
export interface Page extends PageBody { id: string; at: number; savedAt: number }

/** The IDs are fixed, so add new sections at the end and never change `book`. */
const start = (skill: Skill, book: number, names: string[]): NoteSection[] =>
  names.map((name, i) => ({ id: `00000000-0000-7000-8000-0000000c${String(book).padStart(2, "0")}${String(i + 1).padStart(2, "0")}`, skill, name, order: (i + 1) * 10 }));
/** What each notebook opens with. Dan can rename, move or delete any of them. */
export const START_SECTIONS: Record<Skill, readonly NoteSection[]> = {
  chess: start("chess", 0, ["Roadmap", "Openings", "Middlegames", "Endgames", "Tactics and patterns", "Repertoire", "Game reviews"]),
  piano: start("piano", 1, ["Pieces", "Technique", "Theory", "Ideas"]),
  electronics: start("electronics", 2, ["Projects", "Components", "Circuits", "Code"]),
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

export type Inline = { kind: "text" | "bold" | "italic"; text: string } | { kind: "page" | "url"; to: string; text: string };
export type Block =
  | { kind: "heading"; level: 1 | 2 | 3; inline: Inline[] }
  | { kind: "para" | "quote"; lines: Inline[][] }
  | { kind: "list"; ordered: boolean; start: number; items: Inline[][] }
  /** `line` is the tick box's line in the text, for ticking it. */
  | { kind: "ticks"; items: { line: number; done: boolean; inline: Inline[] }[] }
  | { kind: "table"; head: Inline[][]; rows: Inline[][][] }
  | { kind: "rule" | "progress" };

const INLINE = /\[\[([^[\]\n|]+)(?:\|([^[\]\n]+))?\]\]|\[([^[\]\n]+)\]\((https?:\/\/[^\s()]+(?:\([^\s()]*\)[^\s()]*)*)\)|\*\*(\S(?:[^\n]*?\S)?)\*\*|\*([^\s*](?:[^*\n]*[^\s*])?)\*|(https?:\/\/[^\s<>]*[^\s<>.,;:!?)\]'"])/g;
export function inline(line: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  for (const m of line.matchAll(INLINE)) {
    if (m.index > at) out.push({ kind: "text", text: line.slice(at, m.index) });
    if (m[1] !== undefined) out.push({ kind: "page", to: m[1].trim(), text: (m[2] ?? m[1]).trim() });
    else if (m[4] !== undefined) out.push({ kind: "url", to: m[4], text: m[3]! });
    else if (m[5] !== undefined) out.push({ kind: "bold", text: m[5] });
    else if (m[6] !== undefined) out.push({ kind: "italic", text: m[6] });
    else out.push({ kind: "url", to: m[7]!, text: m[7]! });
    at = m.index + m[0].length;
  }
  if (at < line.length) out.push({ kind: "text", text: line.slice(at) });
  return out;
}

const TICK = /^(\s*[-*]\s+\[)([ xX])(\]\s+)(\S.*)$/;
const MOVE = /^\d+\.(\.\.)?\s*(O-O|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8])/;
const DIVIDER = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?$/;
/** A table row's cells. The | inside [[Page|words]] is part of the link. */
const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").replace(/\[\[[^\]]*\]\]/g, (l) => l.replace("|", "\0")).split("|").map((c) => inline(c.replace("\0", "|").trim()));

/** Turns a page into what is drawn. Chess moves such as "1. e4 e5" can start a line and stay as typed, not a numbered list. */
export function blocks(text: string): Block[] {
  const out: Block[] = [];
  const lines = text.replace(/\r/g, "").split("\n");
  /** The block a line may carry on: none after an empty line. */
  let open: Block | undefined;
  const add = (b: Block) => { out.push(b); open = b; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!, t = line.trim(), last = out.at(-1);
    let m: RegExpExecArray | null;
    if (!t) open = undefined;
    else if (/^[-*•]$/.test(t)) open = undefined; // an empty list item, waiting to be written
    else if ((m = /^(#{1,3})\s+(.+)$/.exec(t))) add({ kind: "heading", level: m[1]!.length as 1 | 2 | 3, inline: inline(m[2]!) });
    else if (t === "{progress}") add({ kind: "progress" });
    else if (t.startsWith("|") && DIVIDER.test(lines[i + 1]?.trim() ?? "")) {
      const table: Block = { kind: "table", head: cells(t), rows: [] };
      for (i += 2; lines[i]?.trim().startsWith("|"); i++) table.rows.push(cells(lines[i]!));
      i--;
      add(table);
    }
    else if (/^(-{3,}|\*{3,})$/.test(t)) add({ kind: "rule" });
    else if ((m = TICK.exec(line))) {
      const item = { line: i, done: m[2] !== " ", inline: inline(m[4]!) };
      if (last?.kind === "ticks") last.items.push(item); else add({ kind: "ticks", items: [item] });
    }
    else if ((m = /^[-*•]\s+(.+)$/.exec(t))) { if (last?.kind === "list" && !last.ordered) last.items.push(inline(m[1]!)); else add({ kind: "list", ordered: false, start: 1, items: [inline(m[1]!)] }); }
    else if (!MOVE.test(t) && (m = /^(\d{1,3})[.)]\s+(.+)$/.exec(t))) { if (last?.kind === "list" && last.ordered) last.items.push(inline(m[2]!)); else add({ kind: "list", ordered: true, start: Number(m[1]), items: [inline(m[2]!)] }); }
    else {
      const kind = t.startsWith(">") ? "quote" : "para", words = inline(kind === "quote" ? t.replace(/^>\s?/, "") : t);
      if (open?.kind === kind) open.lines.push(words); else add({ kind, lines: [words] });
    }
  }
  return out;
}

/** Ticks or clears the tick box on one line. Returns the text unchanged if there is none there. */
export function toggleTick(text: string, line: number): string {
  const lines = text.split("\n");
  lines[line] = (lines[line] ?? "").replace(TICK, (_, a: string, mark: string, b: string, rest: string) => a + (mark === " " ? "x" : " ") + b + rest);
  return line < text.split("\n").length ? lines.join("\n") : text;
}
export function ticksIn(text: string): { done: number; of: number } {
  const marks = text.split("\n").map((l) => TICK.exec(l)?.[2]).filter((m) => m !== undefined);
  return { done: marks.filter((m) => m !== " ").length, of: marks.length };
}

/** A Markdown file as a page: its name is the title, and "section:" between --- lines at the top says where it goes. */
export function pageFromFile(name: string, content: string): { title: string; section: string; text: string } {
  const clean = content.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const front = /^---\n([\s\S]*?)\n---\n?/.exec(clean);
  const section = /^section:\s*(.+)$/im.exec(front?.[1] ?? "")?.[1]?.replace(/^["']|["']$/g, "") ?? "";
  return { title: linkable(name.replace(/\.(md|markdown|txt)$/i, "")).slice(0, MAX_PAGE_TITLE).trim(), section: section.trim().slice(0, MAX_SECTION).trim(), text: (front ? clean.slice(front[0].length) : clean).trim() };
}
