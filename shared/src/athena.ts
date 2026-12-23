/**
 * Athena: books, articles, notes, characters and quotes (D-078, research/R13).
 *
 * Two things are kept: *sources* (a book or an article) and *entries* (a note,
 * a character or a quote). Everything an entry points at is optional, so a
 * thought can be saved with nothing but its words. All of it is records
 * (D-050); progress, lists and reading time are worked out here, never stored.
 */
import type { EntRecord } from "./records";
import { creditedSpans, LONG_SESSION_MS, startedAt, type CountedSession } from "./timer";

export const SOURCE_TYPES = ["book", "article"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];
export const ENTRY_TYPES = ["note", "character", "quote"] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

export const MAX_SOURCE_TITLE = 200;
export const MAX_SOURCE_AUTHOR = 120;
export const MAX_URL = 2000;
export const MAX_CHAPTER = 999;
export const MAX_ENTRY_TITLE = 160;
/** About 9,000 words: far more than a chapter note, and small enough to sync in one record. */
export const MAX_ENTRY_TEXT = 50_000;
export const MAX_CREDIT = 200;
export const MAX_SHELF_NAME = 40;
export const MAX_EMOJI = 16;

/** The built-in "Reading" activity (chronos.ts). */
export const READING_ACTIVITY = "00000000-0000-7000-8000-00000000000a";

export interface SourceBody {
  type: SourceType;
  title: string;
  /** Empty if not known. */
  author: string;
  /** An http(s) link, or empty. */
  url: string;
  /** How many chapters the book has, if Dan gave it. */
  chapters: number | null;
  folder: string | null;
}
/** Where Dan is in a source. Kept apart from its details so the two never overwrite each other. */
export interface PlaceBody { chapter: number | null; done: boolean }
export interface EntryBody {
  type: EntryType;
  /** A chapter's name, a character's name, or empty. */
  title: string;
  text: string;
  source: string | null;
  chapter: number | null;
  /** Who said a quote, or where a loose one came from. */
  credit: string;
  folder: string | null;
  /** The quote section it is in. */
  section: string | null;
  favourite: boolean;
}
export interface FolderBody { name: string }
export interface SectionBody { name: string; emoji: string }
/** What a focus session was spent reading. `ref` is the session ID. */
export interface ReadingBody { source: string; chapter: number | null }

export interface Source extends SourceBody, PlaceBody { id: string; createdAt: number; deleted: boolean; /** Last time Dan read it, moved in it or wrote about it. */ touchedAt: number }
export interface Entry extends EntryBody { id: string; createdAt: number; updatedAt: number }
export interface Folder extends FolderBody { id: string }
export interface Section extends SectionBody { id: string }

const section = (n: number, emoji: string, name: string): Section => ({ id: `00000000-0000-7000-8000-0000000a00${String(n).padStart(2, "0")}`, emoji, name });
/** The sections Dan had in Euly. They can be renamed or deleted like his own. */
export const SECTIONS: readonly Section[] = [
  section(1, "🌗", "Bittersweet"), section(2, "🌊", "Calm"), section(3, "🎬", "Dead Poets Society"), section(4, "🔥", "Discipline"),
  section(5, "⚽", "Football"), section(6, "💡", "Genius"), section(7, "🏛️", "Latin phrases"), section(8, "🌱", "Life"),
  section(9, "🧠", "Mindset"), section(10, "🦁", "Self-belief"),
];

export interface AthenaData {
  /** Deleted ones stay, marked, so writing about them still says where it came from. */
  sources: Source[];
  entries: Entry[];
  folders: Folder[];
  sections: Section[];
  reading: Map<string, ReadingBody>;
}

export const ATHENA_KINDS = [
  "source.set", "source.place", "source.delete", "entry.set", "entry.delete", "folder.set", "folder.delete",
  "section.set", "section.delete", "reading.set", "quote.create", "quote.delete",
] as const;

const newer = (a: EntRecord, b: EntRecord | undefined) => !b || a.createdAt > b.createdAt || (a.createdAt === b.createdAt && a.id > b.id);

/** Everything in Athena: the latest version of each thing wins, and a delete hides it for good. */
export function foldAthena(records: readonly EntRecord[]): AthenaData {
  const latest = new Map<string, Map<string, EntRecord>>();
  const first = new Map<string, number>();
  const deleted = new Set<string>();
  const slot = (name: string, r: EntRecord) => {
    const m = latest.get(name) ?? new Map<string, EntRecord>();
    latest.set(name, m);
    if (newer(r, m.get(r.ref))) m.set(r.ref, r);
    first.set(r.ref, Math.min(first.get(r.ref) ?? Infinity, r.createdAt));
  };
  for (const r of records) {
    switch (r.kind) {
      case "source.delete": case "entry.delete": case "folder.delete": case "section.delete": case "quote.delete":
        deleted.add(r.ref); break;
      case "source.set": slot("source", r); break;
      case "source.place": slot("place", r); break;
      case "folder.set": slot("folder", r); break;
      case "section.set": slot("section", r); break;
      case "reading.set": slot("reading", r); break;
      // Quotes were first planned as a kind of their own (D-020); they read as entries.
      case "entry.set": case "quote.create": slot("entry", r); break;
    }
  }
  const all = <T,>(name: string): [string, EntRecord, T][] => [...(latest.get(name) ?? [])].map(([id, r]) => [id, r, r.body as T]);

  const folders = all<FolderBody>("folder").filter(([id]) => !deleted.has(id)).map(([id, , b]) => ({ id, ...b })).sort(byName);
  const custom = new Map(all<SectionBody>("section").map(([id, , b]) => [id, { id, ...b }]));
  const sections = [...SECTIONS.map((s) => custom.get(s.id) ?? s), ...[...custom.values()].filter((s) => !SECTIONS.some((x) => x.id === s.id))]
    .filter((s) => !deleted.has(s.id)).sort(byName);
  const folderIds = new Set(folders.map((f) => f.id));
  const sectionIds = new Set(sections.map((s) => s.id));

  const entries: Entry[] = all<EntryBody | { text: string; author: string }>("entry").filter(([id]) => !deleted.has(id)).map(([id, r, b]) => {
    const body: EntryBody = "type" in b ? b : { type: "quote", title: "", text: b.text, source: null, chapter: null, credit: b.author, folder: null, section: null, favourite: false };
    return {
      ...body, id, createdAt: first.get(id)!, updatedAt: r.createdAt,
      folder: body.folder && folderIds.has(body.folder) ? body.folder : null,
      section: body.section && sectionIds.has(body.section) ? body.section : null,
    };
  }).sort((a, b) => b.updatedAt - a.updatedAt || (a.id < b.id ? 1 : -1));

  const places = latest.get("place");
  const reading = new Map(all<ReadingBody>("reading").map(([id, , b]) => [id, b]));
  const touched = new Map<string, number>();
  const touch = (id: string | null, at: number) => { if (id) touched.set(id, Math.max(touched.get(id) ?? 0, at)); };
  for (const [id, r] of places ?? []) touch(id, r.createdAt);
  for (const [, r, b] of all<ReadingBody>("reading")) touch(b.source, r.createdAt);
  for (const e of entries) touch(e.source, e.updatedAt);

  const sources = all<SourceBody>("source").map(([id, , b]) => {
    const place = places?.get(id)?.body as PlaceBody | undefined;
    const createdAt = first.get(id)!;
    return {
      ...b, id, createdAt, deleted: deleted.has(id), chapter: place?.chapter ?? null, done: place?.done ?? false,
      folder: b.folder && folderIds.has(b.folder) ? b.folder : null, touchedAt: Math.max(createdAt, touched.get(id) ?? 0),
    };
  }).sort((a, b) => b.touchedAt - a.touchedAt || (a.id < b.id ? 1 : -1));

  return { sources, entries, folders, sections, reading };
}
const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "en-GB");

/** An http(s) address, tidied; null for anything else, so a saved link can never run code. */
export function tidyUrl(text: string): string | null {
  const t = text.trim();
  if (!t || /\s/.test(t)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : /^[^/]+\.[a-z]{2,}(\/|$|\?)/i.test(t) ? `https://${t}` : null;
  if (!withScheme) return null;
  try {
    const u = new URL(withScheme);
    return (u.protocol === "https:" || u.protocol === "http:") && u.href.length <= MAX_URL ? u.href : null;
  } catch {
    return null;
  }
}
export const siteOf = (url: string): string => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };

/** A readable title for a link saved on its own: ".../p/the-waiting-mind" becomes "The waiting mind". */
export function titleFromUrl(url: string): string {
  try {
    const last = new URL(url).pathname.split("/").filter(Boolean).at(-1) ?? "";
    const words = decodeURIComponent(last).replace(/\.[a-z]{2,5}$/i, "").replace(/[-_+]+/g, " ").trim();
    if (/[a-z]{3}/i.test(words)) return (words[0]!.toUpperCase() + words.slice(1)).slice(0, MAX_SOURCE_TITLE).trim();
  } catch { /* fall through to the site */ }
  return siteOf(url) || url.slice(0, MAX_SOURCE_TITLE);
}

/** How far through a book Dan is, 0 to 1, or null without a chapter count. */
export function progressOf(s: Pick<Source, "chapter" | "chapters" | "done">): number | null {
  if (s.done) return 1;
  return s.chapters && s.chapter ? Math.min(1, s.chapter / s.chapters) : null;
}
export const chapterLabel = (chapter: number | null, long = false) => (chapter === null ? "" : `${long ? "Chapter" : "Ch."} ${chapter}`);

export interface ChapterRow { chapter: number; /** Null for the chapter Dan is on before he writes about it. */ note: Entry | null; reading: boolean }
/** A book's Chapters tab: one row per chapter note, latest chapter first, with Dan's current chapter always there. */
export function chapterRows(source: Source, entries: readonly Entry[]): ChapterRow[] {
  const here = source.done ? null : source.chapter;
  const rows: ChapterRow[] = entries
    .filter((e) => e.type === "note" && e.source === source.id && e.chapter !== null)
    .map((e) => ({ chapter: e.chapter!, note: e, reading: e.chapter === here }));
  if (here !== null && !rows.some((r) => r.chapter === here)) rows.push({ chapter: here, note: null, reading: true });
  return rows.sort((a, b) => b.chapter - a.chapter || (b.note?.updatedAt ?? 0) - (a.note?.updatedAt ?? 0));
}

/** The home screen's trail: one bar per chapter up to where Dan is, lit where he has written. */
export function trail(source: Source, entries: readonly Entry[], max = 40): boolean[] {
  const noted = new Set(entries.filter((e) => e.source === source.id && e.chapter !== null).map((e) => e.chapter));
  const to = source.chapter ?? 0;
  const from = Math.max(1, to - max + 1);
  return Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => noted.has(from + i));
}

/** An entry is in its own folder, or in its book's: moving a book moves its writing with it. */
export const folderOf = (e: Entry, sources: readonly Source[]): string | null =>
  e.folder ?? sources.find((s) => s.id === e.source && !s.deleted)?.folder ?? null;

const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[’‘]/g, "'").toLowerCase();
/** Matches when every word typed appears somewhere: titles, text, who said it, the source or the chapter. */
export function searchAthena(data: Pick<AthenaData, "sources" | "entries">, query: string): { sources: Source[]; entries: Entry[] } {
  const words = plain(query).split(/\s+/).filter(Boolean);
  if (!words.length) return { sources: [], entries: [] };
  const hit = (...parts: string[]) => { const text = plain(parts.join(" ")); return words.every((w) => text.includes(w)); };
  const byId = new Map(data.sources.map((s) => [s.id, s]));
  return {
    sources: data.sources.filter((s) => !s.deleted && hit(s.title, s.author, siteOf(s.url))),
    entries: data.entries.filter((e) => {
      const s = e.source ? byId.get(e.source) : undefined;
      return hit(e.title, e.text, e.credit, s?.title ?? "", s?.author ?? "", chapterLabel(e.chapter), chapterLabel(e.chapter, true));
    }),
  };
}

/** "Marcus Aurelius · Meditations · Ch. 5": where a quote came from, in words. */
export function creditOf(e: Entry, sources: readonly Source[]): string {
  const s = sources.find((x) => x.id === e.source);
  const who = e.credit || s?.author || "";
  return [who, s?.title ?? "", chapterLabel(e.chapter)].filter(Boolean).join(" · ");
}

/** Cockpit's quote: any of them at random. `roll` is 0 to 1, picked once each time Cockpit opens. */
export function randomQuote(entries: readonly Entry[], roll: number): Entry | null {
  const quotes = entries.filter((e) => e.type === "quote").sort((a, b) => (a.id < b.id ? -1 : 1));
  return quotes[Math.min(quotes.length - 1, Math.floor(roll * quotes.length))] ?? null;
}

export const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

export interface ReadingSession extends CountedSession { activityId: string | null; confirmed: boolean }
export interface ReadingRow { id: string; at: number; source: string | null; chapter: number | null; ms: number; /** Over three hours and not confirmed yet, so it earns nothing until Dan checks it (D-023). */ held: boolean }
/**
 * Finished reading sessions, newest first: those started from Athena, and any
 * Reading session from Sanctuary. Pass every finished session, so time that
 * overlaps another one is counted once, as it is for XP.
 */
export function readingRows(sessions: readonly ReadingSession[], reading: ReadonlyMap<string, ReadingBody>): ReadingRow[] {
  const credited = creditedSpans(sessions);
  return sessions
    .filter((s) => reading.has(s.id) || s.activityId === READING_ACTIVITY)
    .map((s) => {
      const about = reading.get(s.id);
      const ms = (credited.get(s.id) ?? []).reduce((n, p) => n + p.to - p.from, 0);
      return { id: s.id, at: startedAt(s.events), source: about?.source ?? null, chapter: about?.chapter ?? null, ms, held: !s.confirmed && ms > LONG_SESSION_MS };
    })
    .sort((a, b) => b.at - a.at);
}

/** A whole number that is always the same for one ID: it picks a book's artwork and colour. */
export function seedOf(id: string): number {
  let n = 2166136261;
  for (let i = 0; i < id.length; i++) n = Math.imul(n ^ id.charCodeAt(i), 16777619);
  return n >>> 0;
}

export interface MapDot { entry: Entry; x: number; y: number }
export interface MapStar { source: Source; x: number; y: number; r: number; around: MapDot[] }
/** Most stars, dots round one star, and loose dots the map draws; the rest are in the lists. */
export const MAP_STARS = 24, MAP_AROUND = 10, MAP_LOOSE = 36;
/** A small library keeps this many places on the map, so the first books have somewhere to land. */
export const MAP_PLACES = 6;
const GOLDEN = 2.399963; // radians: spreads points round a circle with no two in line
/**
 * Where everything sits on the library's star map, on a 400 by 400 square.
 * Books spiral out from the middle in the order they were added, so a star
 * stays where it is as the library grows, until there are more than fit.
 * `places` are where the next few books will go.
 */
export function starMap(sources: readonly Source[], entries: readonly Entry[]): { stars: MapStar[]; loose: MapDot[]; places: { x: number; y: number }[]; lines: { x1: number; y1: number; x2: number; y2: number }[] } {
  const round = (n: number) => Math.round(n * 10) / 10;
  const at = (x: number, y: number, r: number, a: number) => ({ x: round(x + Math.cos(a) * r), y: round(y + Math.sin(a) * r) });
  const live = sources.filter((s) => !s.deleted);
  const shown = [...live].sort((a, b) => b.touchedAt - a.touchedAt).slice(0, MAP_STARS).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  const place = (i: number) => at(200, 200, 54 + 24 * Math.sqrt(i + 0.6), i * GOLDEN - 0.7);
  const stars = shown.map((source, i): MapStar => {
    const mine = entries.filter((e) => e.source === source.id);
    const here = place(i);
    return { source, ...here, r: round(4 + Math.min(4, Math.sqrt(mine.length))), around: mine.slice(0, MAP_AROUND).map((entry, j) => ({ entry, ...at(here.x, here.y, 17 + (j % 3) * 4, j * GOLDEN + i) })) };
  });
  const ids = new Set(live.map((s) => s.id));
  const loose = entries.filter((e) => !e.source || !ids.has(e.source)).slice(0, MAP_LOOSE).map((entry) => ({ entry, ...at(200, 200, 178 + (seedOf(entry.id) % 7), (seedOf(entry.id) % 6283) / 1000) }));
  const lines = stars.flatMap((s, i) => {
    const next = s.source.folder ? stars.slice(i + 1).find((o) => o.source.folder === s.source.folder) : undefined;
    return next ? [{ x1: s.x, y1: s.y, x2: next.x, y2: next.y }] : [];
  });
  const places = Array.from({ length: Math.max(0, MAP_PLACES - stars.length) }, (_, i) => place(stars.length + i));
  return { stars, loose, places, lines };
}

/** The book page's grid of chapters: every one when there are few, or the stretch around where Dan is. */
export function chapterGrid(source: Source, entries: readonly Entry[], most = 40): { chapter: number; note: Entry | null; read: boolean; here: boolean }[] {
  const notes = new Map<number, Entry>();
  for (const e of entries) if (e.type === "note" && e.source === source.id && e.chapter !== null && !notes.has(e.chapter)) notes.set(e.chapter, e);
  const last = Math.max(source.chapters ?? 0, source.chapter ?? 0, ...notes.keys());
  const from = Math.max(1, Math.min(last - most + 1, (source.chapter ?? 1) - Math.floor(most / 2)));
  return Array.from({ length: Math.min(most, last) }, (_, i) => {
    const chapter = from + i;
    return { chapter, note: notes.get(chapter) ?? null, read: source.done || chapter < (source.chapter ?? 0), here: !source.done && chapter === source.chapter };
  });
}
