/**
 * Dan's revision Sheet as an editable table in Academy (D-069). Every edit
 * saves to the Google Sheet through the Worker, which refuses one if that cell
 * changed in the Sheet meanwhile. The last copy read stays on the device so the
 * table opens at once; it can be edited once the live one has loaded.
 */
import { british } from "./format";
import "./SheetTable.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SheetEdit, SheetFields } from "../../../shared/src/academy/sheet-sync";
import { daysBetween } from "../../../shared/src/academy/revision";
import { SUBJECTS } from "../../../shared/src/academy/subjects";
import { dayKey } from "../../../shared/src/day";
import { getMeta, setMeta } from "../db/write";
import { editSheet, sheetTable, type SheetTable as Table, type TableRow } from "../google";
import { db, sync } from "../state";
import { SHEET_CHANGED } from "../nexus/academy";

const COPY = "academy.sheet";
/** The Key in Dan's Sheet. */
const DIFFICULTY = ["Understood + memorised", "Understood", "Needs more work", "Somewhat have an idea", "Didn't understand a thing!"];
/** The Sheet's "Last Reviewed colours": within 7 days, 8 to 13, 14 to 20, 21 or more. */
const ageBand = (days: number) => (days <= 7 ? 1 : days <= 13 ? 2 : days <= 20 ? 3 : 4);
const daysSince = (row: TableRow, today: string) => (row.date && row.date !== "other" ? daysBetween(row.date, today) : null);
const agoText = (days: number) => (days === 0 ? "Today" : days === 1 ? "Yesterday" : days < 0 ? "Ahead" : `${days} days ago`);
const dateText = (date: string) => british(new Date(`${date}T12:00:00Z`), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
/** How long the "Undo" bar stays up. */
const UNDO_MS = 15_000;
const VIEWS = [
  { id: "all", name: "All", has: () => true },
  { id: "never", name: "Never reviewed", has: (r: TableRow) => !r.date },
  { id: "stale", name: "21+ days ago", has: (r: TableRow, today: string) => (daysSince(r, today) ?? 0) >= 21 },
  { id: "hard", name: "Difficulty 4–5", has: (r: TableRow) => typeof r.difficulty === "number" && r.difficulty >= 4 },
] as const;
const message = (err: unknown) => (err instanceof Error ? err.message : String(err));
const elsewhere = "Holds a formula or something else: change it in Google Sheets";

type Save = (row: TableRow, change: Partial<SheetFields>) => void;

export function SheetTable({ subjectId, onSubject, onBack }: { subjectId: string; onSubject: (id: string) => void; onBack: () => void }) {
  const [table, setTable] = useState<Table | null>(null);
  const [live, setLive] = useState(false);
  const [queued, setQueued] = useState<SheetEdit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ title: string; edit: SheetEdit } | null>(null);
  // The rows a view held when it was picked: one that is edited stays put.
  const [view, setView] = useState<{ id: string; keys: Set<string> | null }>({ id: "all", keys: null });
  const [closed, setClosed] = useState<Set<string>>(new Set());
  const line = useRef<Promise<void>>(Promise.resolve());

  const show = useCallback((t: Table) => {
    setTable(t);
    setLive(true);
    void setMeta(db, COPY, t);
    if (t.ticked || t.removed) void sync.now(); // fetch the ticks the Sheet just made
  }, []);
  /** Reads and edits go one at a time, in order. */
  const next = useCallback((work: () => Promise<void>) => (line.current = line.current.then(work)), []);
  const load = useCallback(() => next(async () => {
    try {
      show(await sheetTable());
      setError(null);
    } catch (err) {
      setLive(false);
      setError(message(err));
    }
  }), [next, show]);

  useEffect(() => {
    void getMeta<Table>(db, COPY).then((t) => { if (t) setTable((now) => now ?? t); });
    void load();
    const every = setInterval(() => { if (document.visibilityState === "visible") void load(); }, 60_000);
    const changed = () => void load(); // Nexus wrote to it
    window.addEventListener(SHEET_CHANGED, changed);
    return () => { clearInterval(every); window.removeEventListener(SHEET_CHANGED, changed); };
  }, [load]);

  useEffect(() => { setView({ id: "all", keys: null }); setClosed(new Set()); }, [subjectId]);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [undo]);

  const send = (edit: SheetEdit, title: string, undoing = false) => {
    setQueued((q) => [...q, edit]);
    setUndo(null);
    setError(null);
    void next(async () => {
      try {
        show(await editSheet(edit));
        if (!undoing) setUndo({ title, edit: { key: edit.key, change: edit.seen, seen: edit.change } });
      } catch (err) {
        const problem = message(err);
        await sheetTable().then(show, () => setLive(false));
        setError(problem);
      } finally {
        setQueued((q) => q.filter((e) => e !== edit));
      }
    });
  };
  const save: Save = (row, change) => {
    const seen = Object.fromEntries(Object.keys(change).map((k) => [k, row[k as keyof SheetFields]])) as Partial<SheetFields>;
    send({ key: row.key, change, seen }, row.title);
  };

  // Edits still on their way are shown as already made.
  const rows = useMemo(() => {
    const all = (table?.rows ?? []).filter((r) => r.subject === subjectId);
    return queued.length ? all.map((r) => queued.reduce((x, e) => (e.key === r.key ? { ...x, ...e.change } : x), r)) : all;
  }, [table, queued, subjectId]);
  const sections = useMemo(() => {
    const out: { name: string; rows: TableRow[] }[] = [];
    for (const r of rows) {
      const last = out[out.length - 1];
      if (last?.name === r.section) last.rows.push(r);
      else out.push({ name: r.section, rows: [r] });
    }
    return out;
  }, [rows]);
  const today = dayKey(Date.now());
  const reviewed = rows.filter((r) => r.date).length;
  const share = rows.length ? reviewed / rows.length : 0;
  const saving = queued.length > 0;
  const pending = new Set(queued.map((e) => e.key));
  const visible = (r: TableRow) => !view.keys || view.keys.has(r.key);
  const toggle = (id: string) => setClosed((was) => {
    const now = new Set(was);
    if (!now.delete(id)) now.add(id);
    return now;
  });

  return (
    <div className="sheet-view">
      <section className="panel subjects" aria-label="Subjects">
        <div className="row">
          <button className="back" onClick={onBack}>← Overview</button>
          {SUBJECTS.map((s) => <button key={s.id} className={s.id === subjectId ? "chosen" : ""} aria-pressed={s.id === subjectId} onClick={() => onSubject(s.id)}>{s.name}</button>)}
        </div>
      </section>
      <section className="panel" aria-labelledby="sheet-view-title">
        <header className="sheet-head">
          {rows.length > 0 && (
            <svg className="sheet-ring" viewBox="0 0 64 64" aria-hidden="true">
              <circle cx="32" cy="32" r="30" pathLength="60" className="ticks" />
              <circle cx="32" cy="32" r="24" className="track" />
              <circle cx="32" cy="32" r="24" pathLength="100" className="fill" strokeDasharray="100 100" strokeDashoffset={100 - share * 100} />
              <text x="32" y="33">{Math.round(share * 100)}%</text>
            </svg>
          )}
          <div>
            <h2 id="sheet-view-title">Revision Sheet</h2>
            {rows.length > 0 && <p className="sheet-count">{reviewed} of {rows.length} topics reviewed</p>}
          </div>
          <p className="sheet-status" data-state={saving ? "saving" : live ? "saved" : "waiting"}>
            <span role="status">{saving ? "Saving…" : !live ? (error ? "Not connected: this is the last copy" : "Loading the Sheet…") : "Saved to Google Sheets"}</span>
            {table && <a href={table.url} target="_blank" rel="noreferrer">Open in Google Sheets</a>}
          </p>
        </header>
        {live && !rows.length && <p className="reading-note">This subject has no tab in your Sheet.</p>}
        {rows.length > 0 && (
          <div className="sheet-views" role="group" aria-label="Show topics">
            {VIEWS.map((v) => {
              const keys = rows.filter((r) => v.has(r, today)).map((r) => r.key);
              return (
                <button key={v.id} aria-pressed={view.id === v.id} onClick={() => setView({ id: v.id, keys: v.id === "all" ? null : new Set(keys) })}>
                  {v.name} <b>{keys.length}</b>
                </button>
              );
            })}
          </div>
        )}
        {rows.length > 0 && !rows.some(visible) && <p className="reading-note">No topics here.</p>}
        {rows.some(visible) && (
          <table className="sheet-table">
            <thead><tr><th>Ref</th><th>Topic</th><th>Last reviewed</th><th><span className="sheet-hidden">Reviewed today</span></th><th>Difficulty</th><th>Reviews</th><th>Notes</th></tr></thead>
            {sections.map((s, i) => {
              const shown = s.rows.filter(visible);
              if (!shown.length) return null;
              const id = `${s.name}${i}`;
              const open = !closed.has(id);
              const done = s.rows.filter((r) => r.date).length;
              return (
                <tbody key={id}>
                  {s.name && (
                    <tr className="sheet-section">
                      <th colSpan={7} scope="rowgroup">
                        <button aria-expanded={open} onClick={() => toggle(id)}>
                          <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M4 2l4 4-4 4" /></svg>
                          <span className="sheet-name">{s.name}</span>
                          <span className="sheet-progress" aria-hidden="true"><i style={{ width: `${(done / s.rows.length) * 100}%` }} /></span>
                          <span className="sheet-done" aria-label={`${done} of ${s.rows.length} reviewed`}>{done}/{s.rows.length}</span>
                        </button>
                      </th>
                    </tr>
                  )}
                  {open && shown.map((r) => <Row key={r.key} row={r} today={today} locked={!live} pending={pending.has(r.key)} save={save} />)}
                </tbody>
              );
            })}
          </table>
        )}
      </section>
      {/* Kept in view, as the row being edited is often far down the page. */}
      {(error || (undo && !saving && live)) && (
        <div className="sheet-toast" key={error ?? undo?.title}>
          {error ? (
            <p className="error" role="alert">{error} {!live && <button className="link" onClick={onBack}>Check the Google Sheet panel on the overview</button>}</p>
          ) : undo && (
            <><span>Saved: {undo.title}</span><button aria-label={`Undo change to ${undo.title}`} onClick={() => send(undo.edit, undo.title, true)}>Undo</button></>
          )}
        </div>
      )}
    </div>
  );
}

function Row({ row, today, locked, pending, save }: { row: TableRow; today: string; locked: boolean; pending: boolean; save: Save }) {
  const days = daysSince(row, today);
  const count = row.count ?? 0;
  const level = typeof row.difficulty === "number" ? row.difficulty : null;
  return (
    <tr data-pending={pending || undefined}>
      <td className="sheet-ref">{row.ref}</td>
      <th scope="row" className="sheet-topic">{row.title}</th>
      <td className="sheet-date" data-age={days === null ? undefined : ageBand(days)}>
        {row.date === "other" ? <span title={elsewhere}>In Sheets</span> : (
          <div className="sheet-cell">
            <span className="sheet-shown" aria-hidden="true">{row.date && days !== null ? <><b>{dateText(row.date)}</b><small>{agoText(days)}</small></> : <i>Never</i>}</span>
            <Draft type="date" label={`Last reviewed: ${row.title}`} value={row.date ?? ""} max={today} disabled={locked}
              commit={(v) => (v === "" || (v >= "2000-01-01" && v <= today)) && (save(row, { date: v || null }), true)} />
          </div>
        )}
      </td>
      <td className="sheet-today">
        {row.date !== "other" && (
          <button className="sheet-tick" data-done={row.date === today || undefined} disabled={locked || row.date === today} aria-label={`Reviewed ${row.title} today`} title="Reviewed today: sets the date and adds 1 review"
            onClick={() => save(row, row.count === null ? { date: today } : { date: today, count: count + 1 })}>
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.8" /></svg>
          </button>
        )}
      </td>
      <td className="sheet-difficulty" data-level={level ?? undefined}>
        {row.difficulty === "other" ? <span title={elsewhere}>In Sheets</span> : (
          <div className="sheet-cell">
            <span className="sheet-shown" aria-hidden="true">{level ? <><b>{level}</b><small>{DIFFICULTY[level - 1]}</small></> : <i>Not rated</i>}</span>
            <select aria-label={`Difficulty: ${row.title}`} value={level ?? ""} disabled={locked}
              onChange={(e) => save(row, { difficulty: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Not rated</option>
              {DIFFICULTY.map((d, i) => <option key={d} value={i + 1}>{i + 1} · {d}</option>)}
            </select>
          </div>
        )}
      </td>
      <td className="sheet-reviews">
        {row.count === null ? <span title={elsewhere}>In Sheets</span> : (
          <div>
            <Draft type="number" label={`Reviews: ${row.title}`} value={String(count)} disabled={locked}
              commit={(v) => /^\d{1,3}$/.test(v) && (save(row, { count: Number(v) }), true)} />
            <span className="sheet-progress" role="img" aria-label={`${count} of 10 reviews`}><i style={{ width: `calc(${Math.min(count, 10) * 10}% - 2px)` }} /></span>
          </div>
        )}
      </td>
      <td className="sheet-notes">
        {row.notes === "other" ? <span title={elsewhere}>In Sheets</span>
          : <Draft type="text" label={`Notes: ${row.title}`} value={row.notes} disabled={locked}
              commit={(v) => !v.startsWith("=") && (save(row, { notes: v }), true)} />}
      </td>
    </tr>
  );
}

/** A cell that saves on Enter or on leaving it, and goes back on Escape or when the value isn't allowed. */
function Draft({ type, label, value, max, disabled, commit }: {
  type: "date" | "number" | "text"; label: string; value: string; max?: string; disabled: boolean; commit: (v: string) => boolean;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const cancelled = useRef(false);
  const done = () => {
    const v = draft?.trim();
    if (!cancelled.current && v !== undefined && v !== value) commit(v);
    cancelled.current = false;
    setDraft(null);
  };
  const shared = {
    "aria-label": label, value: draft ?? value, disabled, onBlur: done,
    onKeyDown: (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (e.key === "Escape") cancelled.current = true;
      if (e.key === "Escape" || e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
    },
  };
  return type === "text"
    ? <textarea {...shared} rows={1} placeholder="Add a note" maxLength={1000} onChange={(e) => setDraft(e.target.value.replace(/\n/g, " "))} />
    : <input {...shared} type={type} {...(type === "number" ? { min: 0, max: 999, inputMode: "numeric" as const } : max ? { max } : {})} 
        // A tap anywhere on the date opens the calendar, not only its small icon.
        onClick={(e) => { if (type === "date") try { e.currentTarget.showPicker(); } catch { /* the browser opens it itself */ } }}
        onChange={(e) => setDraft(e.target.value)} />;
}
