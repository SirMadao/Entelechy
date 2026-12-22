/**
 * Dan's revision Sheet as an editable table in Academy (D-069). Every edit
 * saves to the Google Sheet through the Worker, which refuses one if that cell
 * changed in the Sheet meanwhile. The last copy read stays on the device so the
 * table opens at once; it can be edited once the live one has loaded.
 */
import "./SheetTable.css";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SheetEdit, SheetFields } from "../../../shared/src/academy/sheet-sync";
import { daysBetween } from "../../../shared/src/academy/revision";
import { SUBJECTS } from "../../../shared/src/academy/subjects";
import { dayKey } from "../../../shared/src/day";
import { getMeta, setMeta } from "../db/write";
import { editSheet, sheetTable, type SheetTable as Table, type TableRow } from "../google";
import { db, sync } from "../state";

const COPY = "academy.sheet";
/** The Key in Dan's Sheet. */
const DIFFICULTY = ["Understood + memorised", "Understood", "Needs more work", "Somewhat have an idea", "Didn't understand a thing!"];
/** The Sheet's "Last Reviewed colours": within 7 days, 8 to 13, 14 to 20, 21 or more. */
const ageBand = (days: number) => (days <= 7 ? 1 : days <= 13 ? 2 : days <= 20 ? 3 : 4);
const message = (err: unknown) => (err instanceof Error ? err.message : String(err));
const elsewhere = "Holds a formula or something else: change it in Google Sheets";

type Save = (row: TableRow, change: Partial<SheetFields>) => void;

export function SheetTable({ subjectId, onSubject, onBack }: { subjectId: string; onSubject: (id: string) => void; onBack: () => void }) {
  const [table, setTable] = useState<Table | null>(null);
  const [live, setLive] = useState(false);
  const [queued, setQueued] = useState<SheetEdit[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [undo, setUndo] = useState<{ title: string; edit: SheetEdit } | null>(null);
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
    return () => clearInterval(every);
  }, [load]);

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
  const dated = rows.filter((r) => r.date && r.date !== "other");
  const stale = dated.filter((r) => daysBetween(r.date!, today) >= 21).length;

  return (
    <div className="sheet-view">
      <section className="panel subjects" aria-label="Subjects">
        <div className="row">
          <button className="link" onClick={onBack}>← Overview</button>
          {SUBJECTS.map((s) => <button key={s.id} className={s.id === subjectId ? "chosen" : ""} aria-pressed={s.id === subjectId} onClick={() => onSubject(s.id)}>{s.name}</button>)}
        </div>
      </section>
      <section className="panel" aria-labelledby="sheet-view-title">
        <div className="panel-head"><h2 id="sheet-view-title">Revision Sheet</h2></div>
        <p className="muted small sheet-status">
          {rows.length > 0 && <span>{dated.length} of {rows.length} reviewed · {stale} not for 21+ days</span>}
          <span role="status">{queued.length ? "Saving…" : !live ? (error ? "Not connected: this is the last copy" : "Loading the Sheet…") : "Saved to Google Sheets"}</span>
          {undo && !queued.length && live && <button className="link" onClick={() => send(undo.edit, undo.title, true)}>Undo change to {undo.title}</button>}
          {table && <a href={table.url} target="_blank" rel="noreferrer">Open in Google Sheets</a>}
        </p>
        {error && <p className="error" role="alert">{error} {!live && <button className="link" onClick={onBack}>Check the Google Sheet panel on the overview</button>}</p>}
        {live && !rows.length && <p className="reading-note">This subject has no tab in your Sheet.</p>}
        {rows.length > 0 && <p className="muted small">Difficulty: {DIFFICULTY.map((d, i) => `${i + 1} ${d}`).join(" · ")}</p>}
        {rows.length > 0 && (
          <table className="sheet-table">
            <thead><tr><th>Ref</th><th>Topic</th><th>Last reviewed</th><th>Days</th><th>Difficulty</th><th>Reviews</th><th>Progress</th><th>Notes</th></tr></thead>
            <tbody>
              {sections.map((s, i) => (
                <Fragment key={`${s.name}${i}`}>
                  {s.name && <tr className="sheet-section"><th colSpan={8} scope="rowgroup">{s.name}</th></tr>}
                  {s.rows.map((r) => <Row key={r.key} row={r} today={today} locked={!live} save={save} />)}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function Row({ row, today, locked, save }: { row: TableRow; today: string; locked: boolean; save: Save }) {
  const days = row.date && row.date !== "other" ? daysBetween(row.date, today) : null;
  const count = row.count ?? 0;
  return (
    <tr>
      <td className="sheet-ref">{row.ref}</td>
      <th scope="row">{row.title}</th>
      <td data-label="Last reviewed" className="sheet-date" data-age={days === null ? undefined : ageBand(days)}>
        {row.date === "other" ? <span title={elsewhere}>—</span> : (
          <>
            <Draft type="date" label={`Last reviewed: ${row.title}`} value={row.date ?? ""} max={today} disabled={locked}
              commit={(v) => (v === "" || (v >= "2000-01-01" && v <= today)) && (save(row, { date: v || null }), true)} />
            <button className="tick" disabled={locked || row.date === today} aria-label={`Reviewed ${row.title} today`} title="Reviewed today: sets the date and adds 1 review"
              onClick={() => save(row, row.count === null ? { date: today } : { date: today, count: count + 1 })}>✓</button>
          </>
        )}
      </td>
      <td data-label="Days" className="mono">{days ?? ""}</td>
      <td data-label="Difficulty" className="sheet-difficulty" data-level={row.difficulty ?? undefined}>
        {row.difficulty === "other" ? <span title={elsewhere}>—</span> : (
          <select aria-label={`Difficulty: ${row.title}`} title={row.difficulty ? DIFFICULTY[row.difficulty - 1] : "Not rated"} value={row.difficulty ?? ""} disabled={locked}
            onChange={(e) => save(row, { difficulty: e.target.value ? Number(e.target.value) : null })}>
            <option value="">–</option>
            {DIFFICULTY.map((d, i) => <option key={d} value={i + 1}>{i + 1}</option>)}
          </select>
        )}
      </td>
      <td data-label="Reviews">
        {row.count === null ? <span title={elsewhere}>—</span>
          : <Draft type="number" label={`Reviews: ${row.title}`} value={String(count)} disabled={locked}
              commit={(v) => /^\d{1,3}$/.test(v) && (save(row, { count: Number(v) }), true)} />}
      </td>
      <td className="sheet-bar"><span className="sheet-progress" role="img" aria-label={`${count} of 10 reviews`}><i style={{ width: `${Math.min(count, 10) * 10}%` }} /></span></td>
      <td data-label="Notes" className="sheet-notes">
        {row.notes === "other" ? <span title={elsewhere}>—</span>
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
    ? <textarea {...shared} rows={1} maxLength={1000} onChange={(e) => setDraft(e.target.value.replace(/\n/g, " "))} />
    : <input {...shared} type={type} {...(type === "number" ? { min: 0, max: 999, inputMode: "numeric" as const } : max ? { max } : {})} onChange={(e) => setDraft(e.target.value)} />;
}
