/**
 * One-off import of Dan's revision Sheet (D-018): one subject tab, downloaded
 * as CSV. Every match is shown before anything is saved.
 */
import { useState } from "react";
import { planImport, readSheet, subjectById, ticksToWrite, type ImportItem } from "../../../shared/src/academy/sheet-import";
import { lastRevised, type Tick } from "../../../shared/src/academy/revision";
import { topicTitle } from "../../../shared/src/academy/subjects";
import { importTicks } from "../db/academy";
import { db, sync } from "../state";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });

export function SheetImport({ subjectId, ticks, onSubject, onClose, refresh }: {
  subjectId: string;
  ticks: Tick[];
  onSubject: (id: string) => void;
  onClose: () => void;
  refresh: () => Promise<void>;
}) {
  const [plan, setPlan] = useState<{ subject: string; items: ImportItem[]; never: number } | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setMessage(null);
    const read = readSheet(await file.text());
    if (read.problem) { setPlan(null); setMessage(read.problem); return; }
    const id = read.subjectId ?? subjectId;
    const spec = subjectById(id)!;
    if (id !== subjectId) onSubject(id);
    setPlan({ subject: id, items: planImport(spec, read.rows), never: read.rows.filter((r) => !r.last).length });
  };

  const spec = plan ? subjectById(plan.subject)! : null;
  const toWrite = plan ? ticksToWrite(plan.items, lastRevised(ticks, plan.subject)) : [];
  const unmatched = plan ? plan.items.filter((i) => !i.codes.length).length : 0;

  const save = async () => {
    if (!plan) return;
    const n = await importTicks(db, plan.subject, toWrite);
    await refresh();
    sync.soon();
    setPlan(null);
    setMessage(`Imported ${plural(n, "topic")} as revised.`);
  };

  return (
    <section className="panel sheet-import" aria-labelledby="import-title">
      <div className="panel-head"><h2 id="import-title">Import from your Sheet</h2></div>
      <p className="muted">
        In Google Sheets, open one subject’s tab, then File → Download → Comma-separated values (.csv). Choose that file here.
        Each topic gets its “Last Reviewed” date. Difficulty, notes and review counts are not imported.
      </p>
      <div className="row">
        <label className="file">
          <span className="button">Choose CSV file</span>
          <input type="file" accept=".csv,text/csv" aria-label="Sheet CSV file" onChange={(e) => void choose(e.target.files?.[0])} />
        </label>
        <button className="link" onClick={onClose}>Close</button>
      </div>
      {message && <p role="status">{message}</p>}
      {plan && spec && (
        <>
          <p data-testid="import-summary">
            {spec.fullName}: {plural(plan.items.length, "row")} with a date, {plural(toWrite.length, "topic")} to mark revised
            {unmatched ? `, ${plural(unmatched, "row")} with no matching topic (skipped)` : ""}. {plural(plan.never, "row")} never reviewed {plan.never === 1 ? "is" : "are"} left as {plan.never === 1 ? "it is" : "they are"}.
          </p>
          <div className="import-list">
            <table>
              <thead><tr><th>Sheet row</th><th>Last reviewed</th><th>Spec topic</th></tr></thead>
              <tbody>
                {plan.items.map(({ row, codes }) => (
                  <tr key={row.line} className={codes.length ? "" : "unmatched"}>
                    <td>{row.title}</td>
                    <td className="mono">{shortDay(row.last!)}</td>
                    <td>{codes.length ? codes.map((c) => `${c} ${topicTitle(spec, c)}`).join("; ") : "No match, skipped"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row">
            <button className="primary" disabled={!toWrite.length} onClick={() => void save()}>Import {plural(toWrite.length, "topic")}</button>
            <button onClick={() => setPlan(null)}>Cancel</button>
          </div>
        </>
      )}
    </section>
  );
}
