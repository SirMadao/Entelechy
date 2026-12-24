/**
 * Two-way sync between Academy's revision ticks and Dan's revision Sheet
 * (D-064). This file only works out what should change; the Worker
 * (worker/src/sheet.ts) reads the Sheet, saves the ticks and writes the cells.
 *
 * The two sides do not line up one-to-one: a Sheet row can cover several spec
 * topics and a topic can appear on several rows. So changes are carried
 * across, not states: each pass compares both sides with what the last pass
 * saw (RowState). Copying states would invent history, because a date on one
 * row would spread through a shared topic to rows Dan did not revise.
 *
 * - A new date in the Sheet ticks the row's topics on that day.
 * - A new tick in Entelechy sets "Last Reviewed" on the topic's rows and adds
 *   1 to "# of Reviews", as Dan does by hand. Undoing it puts both back.
 * - The later date wins. An older date never replaces a newer one, clearing a
 *   cell never removes a tick, and a cell that is not a plain date is left alone.
 */
import { parseSheetDate, matchRow, plainKey } from "./sheet-import";
import type { SubjectSpec } from "./subjects";
import { SUBJECTS } from "./subjects";

/** Marks ticks that came from the Sheet, in place of a device's ID. */
export const SHEET_DEVICE = "5e6e1e0c-0000-4000-8000-000000000001";
/** Ticks were first imported from the Sheet on this day; ticks up to it are not sent back to it. */
export const IMPORT_DAY = "2026-12-16";

export interface SyncRow {
  /** Stable across sorting and inserted rows: subject, Ref and topic text. */
  key: string;
  tab: string;
  /** 1-based row in the tab. */
  line: number;
  title: string;
  codes: string[];
  subject: string;
  /** "Last Reviewed": a London day, null when blank, or "other" for anything else (a formula, a note). */
  date: string | null | "other";
  /** "# of Reviews": blank counts as 0; null when it is not a plain number. */
  count: number | null;
  /** The heading above the row, such as "Pure: Proof". */
  section: string;
  ref: string;
  /** Dan's own columns, for the Sheet view. "other": a formula or something else Entelechy won't overwrite. */
  difficulty: number | null | "other";
  notes: string | "other";
  /** Column letters; null when the tab has no such column. */
  difficultyCol: string | null;
  notesCol: string | null;
  /** Column letters. `countCol` is null when the tab has no such column. */
  dateCol: string;
  countCol: string | null;
}

export interface RowState {
  /** The Sheet's date when last seen, or as last written. */
  seen: string | null;
  /** Dan's latest Entelechy tick already dealt with. */
  app: string | null;
  /** The date Entelechy wrote, and what was there before, so an undo can put it back. */
  written: string | null;
  prior: string | null;
  /** "# of Reviews" as written, or null if it was not touched. */
  count: number | null;
  /** Ticks made from this row's current date. */
  ticks: string[];
}
export type SheetState = Record<string, RowState>;

export interface SyncTick { id: string; subject: string; topic: string; on: string; fromSheet: boolean; createdDay: string; createdAt: number }
export interface CellWrite { key: string; tab: string; line: number; date: string | null; dateCol: string; count: number | null; countCol: string | null }
export interface SyncPlan {
  /** Ticks to add, and sheet-made ticks to take back because Dan corrected the date to an earlier one. */
  add: { id: string; subject: string; topic: string; on: string }[];
  remove: string[];
  writes: CellWrite[];
  /** Saved before writing the cells: a pass cut short is then finished, not misread, by the next one. */
  before: SheetState;
  /** Saved after the cells are written. */
  after: SheetState;
}

/* ---------- reading the Sheet ---------- */

const SERIAL_EPOCH = Date.UTC(1899, 11, 30);
const column = (i: number): string => (i < 26 ? "" : column(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26));

function readDate(v: unknown): string | null | "other" {
  if (v === undefined || v === null || (typeof v === "string" && !v.trim())) return null;
  // Sheets sends dates as days since 30 December 1899. Outside 2000 to 2100 it is some other number.
  if (typeof v === "number") return v >= 36526 && v < 73051 ? new Date(SERIAL_EPOCH + Math.floor(v) * 86_400_000).toISOString().slice(0, 10) : "other";
  return (typeof v === "string" && parseSheetDate(v)) || "other";
}

const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");
const CODES: Record<string, RegExp> = { "aqa-7357": /7357/, "edexcel-9fm0": /9FM0/i, "ocr-h446": /H446/i };
const specOf = (title: string): SubjectSpec | undefined => SUBJECTS.find((s) => CODES[s.id]?.test(title));

export const isDifficulty = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5;

/** Matching compares many words, so each row's answer is kept while the Worker stays up. */
const matches = new Map<string, string[]>();

/** The topic rows of one tab, or null when it is not a subject tab. Cells are raw: formulas as text, dates as numbers. */
export function readTab(tab: string, cells: readonly (readonly unknown[])[]): SyncRow[] | null {
  const spec = specOf(cells.slice(0, 4).map((r) => r.map(text).join(" ")).join(" "));
  const header = cells.findIndex((r) => r.some((c) => text(c) === "Topic") && r.some((c) => /^last reviewed$/i.test(text(c))));
  if (!spec || header === -1) return null;
  const h = cells[header]!.map((c) => text(c).toLowerCase());
  const refCol = h.indexOf("ref"), topicCol = h.indexOf("topic"), dateCol = h.indexOf("last reviewed"), countCol = h.indexOf("# of reviews");
  const difficultyCol = h.indexOf("difficulty"), notesCol = h.indexOf("notes");
  const letter = (i: number) => (i === -1 ? null : column(i));
  let section = "";
  const rows: SyncRow[] = [];
  const used = new Map<string, number>();
  cells.slice(header + 1).forEach((r, i) => {
    const title = text(r[topicCol]);
    if (!title) { // section headings have no topic cell
      if (refCol !== -1 && text(r[refCol])) section = text(r[refCol]);
      return;
    }
    const ref = refCol === -1 ? "" : text(r[refCol]);
    const base = `${spec.id}|${ref}|${plainKey(title)}`;
    const n = (used.get(base) ?? 0) + 1;
    used.set(base, n);
    if (!matches.has(base)) matches.set(base, matchRow(spec, { ref, title }));
    const c = countCol === -1 ? null : r[countCol];
    const d = difficultyCol === -1 ? "" : r[difficultyCol] ?? "";
    const note = notesCol === -1 ? "" : r[notesCol] ?? "";
    rows.push({
      key: n === 1 ? base : `${base}|${n}`, tab, line: header + i + 2, title, subject: spec.id, codes: matches.get(base)!,
      date: readDate(r[dateCol]),
      count: c === undefined || c === "" ? 0 : typeof c === "number" ? c : null,
      dateCol: column(dateCol), countCol: letter(countCol),
      section, ref, difficultyCol: letter(difficultyCol), notesCol: letter(notesCol),
      difficulty: d === "" ? null : isDifficulty(d) ? d : "other",
      notes: typeof note === "string" && !note.startsWith("=") ? note : "other",
    });
  });
  return rows;
}

/* ---------- working out the changes ---------- */

const later = (a: string | null, b: string | null) => (a === null ? b : b === null ? a : a > b ? a : b);

export function planSync(
  rows: readonly SyncRow[],
  ticks: readonly SyncTick[],
  state: SheetState,
  o: {
    today: string; linkedAt: number; newId: () => string;
    /** Rows whose date Dan has just cleared in Entelechy: a correction, so their ticks go too. */
    cleared?: readonly string[];
  },
): SyncPlan {
  const plan: SyncPlan = { add: [], remove: [], writes: [], before: { ...state }, after: { ...state } };
  const topicKey = (subject: string, code: string) => `${subject}|${code}`;

  let live = [...ticks];
  const lastTick = (subject: string, code: string) =>
    live.reduce<string | null>((m, t) => (t.subject === subject && t.topic === code ? later(m, t.on) : m), null);
  const datesOn = new Map<string, Set<string>>();
  for (const r of rows) if (r.date && r.date !== "other")
    for (const c of r.codes) datesOn.set(topicKey(r.subject, c), (datesOn.get(topicKey(r.subject, c)) ?? new Set()).add(r.date));

  // Dan's own ticks. Ones made before linking count only if ticked in the app on the day itself, which leaves out the old import.
  const own = new Map<string, string>();
  for (const t of ticks) {
    if (t.fromSheet || !(t.createdAt >= o.linkedAt || (t.on === t.createdDay && t.on > IMPORT_DAY))) continue;
    const k = topicKey(t.subject, t.topic);
    own.set(k, later(own.get(k) ?? null, t.on)!);
  }

  for (const row of rows) {
    if (row.date === "other" || !row.codes.length) continue;
    const st = state[row.key];
    const cell = row.date;
    const ours = !!st?.written && cell === st.written;
    let made = st?.ticks ?? [];

    if (cell === null && o.cleared?.includes(row.key)) {
      const wrong = live.filter((t) => made.includes(t.id) && !datesOn.get(topicKey(t.subject, t.topic))?.has(t.on)).map((t) => t.id);
      plan.remove.push(...wrong);
      live = live.filter((t) => !wrong.includes(t.id));
      made = [];
    }

    // Sheet to Entelechy: the date is new since the last pass, and Entelechy did not write it. A future date is a slip.
    const waiting = cell !== null && cell > o.today;
    if (cell !== null && !waiting && !ours && cell !== (st?.seen ?? null)) {
      if (st?.seen && cell < st.seen) {
        // Corrected to an earlier day: take back what the wrong date ticked, unless another row still says that day.
        const wrong = live.filter((t) => made.includes(t.id) && !datesOn.get(topicKey(t.subject, t.topic))?.has(t.on)).map((t) => t.id);
        plan.remove.push(...wrong);
        live = live.filter((t) => !wrong.includes(t.id));
      }
      made = [];
      for (const topic of row.codes) {
        const last = lastTick(row.subject, topic);
        if (last !== null && last >= cell) continue;
        const tick = { id: o.newId(), subject: row.subject, topic, on: cell };
        plan.add.push(tick);
        live.push({ ...tick, fromSheet: true, createdDay: o.today, createdAt: 0 });
        made.push(tick.id);
      }
    }

    // Entelechy to Sheet: Dan ticked a topic, or undid a tick, since the last pass.
    const app = row.codes.reduce<string | null>((m, c) => later(m, own.get(topicKey(row.subject, c)) ?? null), null);
    const was = st?.app ?? null;
    const next: RowState = {
      seen: waiting ? st?.seen ?? null : cell, app, ticks: made,
      written: ours ? st!.written : null, prior: ours ? st!.prior : null, count: ours ? st!.count : null,
    };
    const write = (date: string | null, count: number | null) =>
      plan.writes.push({ key: row.key, tab: row.tab, line: row.line, date, dateCol: row.dateCol, count, countCol: row.countCol });

    if (app !== null && app !== was && (was === null || app > was) && (cell === null || app > cell)) {
      const count = row.countCol && row.count !== null ? row.count + 1 : null;
      const wrote: RowState = { ...next, written: app, prior: ours ? st!.prior : cell, count };
      write(app, count);
      plan.before[row.key] = { ...wrote, app: was };
      plan.after[row.key] = { ...wrote, seen: app };
    } else if (was !== null && (app === null || app < was) && ours && cell === was) {
      const back = later(app, st!.prior);
      write(back, st!.count !== null && row.count === st!.count ? Math.max(0, st!.count - 1) : null);
      plan.before[row.key] = { ...next, app: was, seen: back };
      const still = back !== null && back !== st!.prior;
      plan.after[row.key] = { ...next, seen: back, written: still ? back : null, prior: still ? st!.prior : null, count: still && st!.count !== null ? st!.count - 1 : null };
    } else {
      plan.before[row.key] = plan.after[row.key] = next;
    }
  }
  return plan;
}

/* ---------- the Sheet view: Dan editing the Sheet inside Entelechy ---------- */

export interface SheetFields { date: string | null; count: number; difficulty: number | null; notes: string }
/** One edit. `seen` is what was on screen, so an edit never lands on top of a change made in the Sheet meanwhile. */
export interface SheetEdit { key: string; change: Partial<SheetFields>; seen: Partial<SheetFields> }
/** A row as Academy's Sheet view shows it. */
export type TableRow = Pick<SyncRow, "key" | "subject" | "section" | "ref" | "title" | "date" | "count" | "difficulty" | "notes">;
export const NOTES_MAX = 1000;

const valid: { [K in keyof SheetFields]: (v: unknown, today: string) => boolean } = {
  date: (v, today) => v === null || (typeof v === "string" && /^20\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v) && v <= today),
  count: (v) => typeof v === "number" && Number.isInteger(v) && v >= 0 && v <= 999,
  difficulty: (v) => v === null || isDifficulty(v),
  // A note starting with "=" would read back as a formula.
  notes: (v) => typeof v === "string" && v.length <= NOTES_MAX && !v.startsWith("="),
};

/** An edit from the app, or null when anything about it is wrong. */
export function parseEdit(input: unknown, today: string): SheetEdit | null {
  const e = input as SheetEdit | null;
  if (typeof e?.key !== "string" || !e.change || typeof e.change !== "object" || !e.seen || typeof e.seen !== "object") return null;
  const fields = Object.keys(e.change) as (keyof SheetFields)[];
  if (!fields.length || fields.some((f) => !Object.hasOwn(valid, f) || !valid[f](e.change[f], today) || !(f in e.seen))) return null;
  return { key: e.key, change: e.change, seen: e.seen };
}
