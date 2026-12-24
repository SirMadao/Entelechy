/**
 * Does what Dan asks of Academy aloud (D-098, shared/src/nexus/academyTalk.ts):
 * edits his revision Sheet the way the Sheet view does, logs a sitting of a
 * past paper and enters its marks. Each is one tap in Academy, and "undo that"
 * takes it back for five minutes.
 */
import { paperGrade } from "../../../shared/src/academy/boundaries";
import { attemptTotal, paperName, type AttemptView, type PaperView } from "../../../shared/src/academy/papers";
import { NOTES_MAX, type SheetEdit, type SheetFields, type TableRow } from "../../../shared/src/academy/sheet-sync";
import { SUBJECTS } from "../../../shared/src/academy/subjects";
import { findRows, type AcademyAsk, type Mark } from "../../../shared/src/nexus";
import { createAttempt, deleteAttempt, loadMarks, saveMarks } from "../db/academy";
import type { EntelechyDb } from "../db/db";
import { getMeta, setMeta } from "../db/write";
import { editSheet, sheetTable, type SheetTable } from "../google";
import { canUndo } from "./deeds";
import type { NexusAnswer } from "./nexus";

export interface AcademyDone {
  reply: string;
  move?: NexusAnswer["move"];
  /** Things just offered: which one Dan picks carries on from here. */
  offer?: { names: string[]; take: (i: number) => Promise<AcademyDone> };
  /** The sitting being marked, so the next marks go to it. */
  marking?: string;
}

/** Tells an open Sheet view that Nexus has changed the Sheet. */
export const SHEET_CHANGED = "entelechy:sheet";
const COPY = "academy.sheet";
const MOST_OFFERED = 4;
const short = (subject: string) => SUBJECTS.find((s) => s.id === subject)?.name.replace(/^(?:AQA|OCR|Edexcel) /, "") ?? "";
const spoken = (p: PaperView) => paperName(p).replace(" · ", ", ");

async function sent(db: EntelechyDb, edit: SheetEdit): Promise<void> {
  const table: SheetTable = await editSheet(edit);
  await setMeta(db, COPY, table);
  window.dispatchEvent(new Event(SHEET_CHANGED));
}

async function changeRow(db: EntelechyDb, row: TableRow, ask: Extract<AcademyAsk, { ask: "sheet" }>["change"], now: number): Promise<AcademyDone> {
  const other = { reply: "That cell holds a formula, sir. It's best changed in Google Sheets." };
  let change: Partial<SheetFields>, reply: string;
  if (ask.to === "difficulty") {
    if (row.difficulty === "other") return other;
    change = { difficulty: ask.level };
    reply = ask.level ? `${row.title}, difficulty ${ask.level}, sir.` : `The difficulty of ${row.title} is cleared, sir.`;
  } else if (ask.to === "note") {
    if (row.notes === "other") return other;
    const notes = [row.notes.trim(), ask.text].filter(Boolean).join("; ").replace(/^=+/, "");
    if (notes.length > NOTES_MAX) return { reply: "There's no room left in that note, sir." };
    change = { notes };
    reply = `Noted on ${row.title}, sir.`;
  } else {
    if (row.date === "other") return other;
    if (row.date === ask.on) return { reply: `${row.title} is already marked for that day, sir.` };
    if (row.date && row.date > ask.on) return { reply: `${row.title} was reviewed after that, sir, so I've left it.` };
    change = { date: ask.on, ...(row.count === null ? {} : { count: row.count + 1 }) };
    reply = `${row.title}, reviewed, sir.`;
  }
  const seen = Object.fromEntries(Object.keys(change).map((k) => [k, row[k as keyof SheetFields]])) as Partial<SheetFields>;
  try {
    await sent(db, { key: row.key, change, seen });
  } catch (err) {
    return { reply: `The Sheet didn't take that, sir. ${err instanceof Error ? err.message : ""}`.trim() };
  }
  canUndo(now, async () => { await sent(db, { key: row.key, change: seen, seen: change }); return "The Sheet is back as it was, sir."; });
  return { reply };
}

/** The sitting being marked: the one just logged, else the newest of the paper open in Academy, if it still has gaps. */
async function sitting(db: EntelechyDb, marking: string | undefined): Promise<{ paper: PaperView; attempt: AttemptView } | null> {
  const { papers, attempts } = await loadMarks(db);
  const paperOf = (a: AttemptView | undefined) => a && papers.find((p) => p.id === a.paperId && !p.deleted);
  const live = attempts.filter((a) => !a.deleted);
  let attempt = live.find((a) => a.id === marking);
  if (!attempt) {
    const open = await getMeta<string>(db, "academy.paperId");
    attempt = live.filter((a) => a.paperId === open).at(-1);
    const paper = paperOf(attempt);
    if (!paper || attemptTotal(paper, attempt!).complete) return null;
  }
  const paper = paperOf(attempt);
  return paper && attempt ? { paper, attempt } : null;
}

async function enterMarks(db: EntelechyDb, asked: { label: string; mark: Mark }[], marking: string | undefined, now: number): Promise<AcademyDone | null> {
  const on = await sitting(db, marking);
  if (!on) return null;
  const { paper, attempt } = on;
  const marks: Record<string, number | "skip"> = {};
  for (const { label, mark } of asked) {
    const part = paper.parts.find((p) => p.label === label);
    if (!part) {
      const parts = paper.parts.filter((p) => p.label.replace(/\D+$/, "") === label);
      return { reply: parts.length ? `Question ${label} has parts, sir: ${parts.map((p) => p.label).join(", ")}.` : `There's no question ${label} on ${spoken(paper)}, sir.`, marking: attempt.id };
    }
    if (typeof mark === "number" && mark > part.marks) return { reply: `Question ${label} is only out of ${part.marks}, sir.`, marking: attempt.id };
    marks[label] = mark === "full" ? part.marks : mark;
  }
  await saveMarks(db, attempt.id, marks, undefined, now);
  const old = Object.fromEntries(Object.keys(marks).flatMap((l) => (attempt.marks[l] === undefined ? [] : [[l, attempt.marks[l]!]])));
  // A mark can be changed but never unentered, here or in Academy.
  canUndo(now, Object.keys(old).length === Object.keys(marks).length
    ? async () => { await saveMarks(db, attempt.id, old); return "The old mark is back, sir."; }
    : async () => "Tell me the right mark and I'll change it, sir.");
  const next: AttemptView = { ...attempt, marks: { ...attempt.marks, ...marks } };
  const total = attemptTotal(paper, next);
  if (!total.complete) {
    const left = paper.parts.length - total.entered;
    return { reply: `Got it, sir. ${total.scored} out of ${total.available}, ${left} to go.`, marking: attempt.id };
  }
  const grade = paperGrade(paper, next, SUBJECTS.find((s) => s.id === paper.subject)?.components[paper.component]?.marks);
  const standard = grade?.grade ? `, ${/^[AE]/.test(grade.grade) ? "an" : "a"} ${grade.grade.replace("*", " star")} standard` : "";
  return { reply: `That's the whole paper, sir: ${total.scored} out of ${total.available}${standard}.`, marking: attempt.id };
}

async function sit(db: EntelechyDb, ask: Extract<AcademyAsk, { ask: "sit" }>, now: number): Promise<AcademyDone> {
  const papers = (await loadMarks(db)).papers.filter((p) => !p.deleted && p.subject === ask.subject && (!ask.component || p.component === ask.component)
    && (!ask.series || p.series.toLowerCase() === ask.series.toLowerCase()));
  const log = async (paper: PaperView): Promise<AcademyDone> => {
    const id = await createAttempt(db, { paperId: paper.id, condition: ask.condition, satOn: ask.on }, now);
    canUndo(now, async () => { await deleteAttempt(db, id); return "That sitting is gone, sir."; });
    const how = ask.condition === "timed" ? "timed" : ask.condition === "help" ? "with help" : "untimed";
    return {
      reply: `${spoken(paper)} is logged as ${how}, sir. ${ask.total === null ? "Tell me your marks" : "I need the marks by question"}, starting with question ${paper.parts[0]!.label}.`,
      move: { go: "open", place: { name: "", hash: `#/academy?view=papers&paper=${encodeURIComponent(paper.id)}` } }, marking: id,
    };
  };
  if (papers.length === 1 && ask.component && ask.series) return log(papers[0]!);
  if (papers.length && papers.length <= MOST_OFFERED) {
    const names = papers.map(spoken);
    return papers.length === 1 ? { reply: `Do you mean ${names[0]}, sir?`, offer: { names, take: () => log(papers[0]!) } }
      : { reply: `Which one, sir: ${names.join(", or ")}?`, offer: { names, take: (i) => log(papers[i]!) } };
  }
  if (papers.length || !ask.component || !ask.series) return { reply: `Which ${short(ask.subject)} paper, sir? Tell me the paper and the year.` };
  const q = new URLSearchParams({ view: "map", subject: ask.subject, component: ask.component, series: ask.series });
  return { reply: "That paper isn't in Academy yet, sir. Add its questions here first, then I can take your marks.", move: { go: "open", place: { name: "", hash: `#/academy?${q}` } } };
}

/** Does it and says so, or null when the words turn out to be about something else. */
export async function doAcademy(db: EntelechyDb, ask: AcademyAsk, now: number, marking?: string): Promise<AcademyDone | null> {
  if (ask.ask === "marks") return enterMarks(db, ask.marks, marking, now);
  if (ask.ask === "sit") return sit(db, ask, now);
  let rows: TableRow[];
  try {
    rows = (await sheetTable()).rows;
  } catch {
    return ask.sure ? { reply: "I can't reach your Google Sheet, sir. Check it's connected in Academy." } : null;
  }
  const found = findRows(ask.topic, ask.subject, rows);
  if (found.length === 1) return changeRow(db, found[0]!, ask.change, now);
  if (!found.length) return ask.sure ? { reply: "I can't find that topic in your Sheet, sir." } : null;
  if (found.length > MOST_OFFERED) return { reply: "Several topics match that, sir. Tell me a little more of its name." };
  const several = new Set(found.map((r) => r.subject)).size > 1;
  const names = found.map((r) => `${r.title}${several ? ` in ${short(r.subject)}` : ""}`);
  return { reply: `Which one, sir: ${names.join(", or ")}?`, offer: { names, take: (i) => changeRow(db, found[i]!, ask.change, now) } };
}
