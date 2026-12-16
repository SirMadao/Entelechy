/**
 * One-off import of Dan's revision Sheet (D-018): one subject tab, downloaded
 * as CSV. Every match is shown before anything is saved.
 */
import { useState } from "react";
import { planImport, readSheets, subjectById, ticksToWrite, type ImportItem } from "../../../shared/src/academy/sheet-import";
import { lastRevised, type Tick } from "../../../shared/src/academy/revision";
import { topicTitle } from "../../../shared/src/academy/subjects";
import { importTicks } from "../db/academy";
import { db, sync } from "../state";

type Plan = { subject: string; items: ImportItem[]; never: number; toWrite: { topic: string; on: string }[] };
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });

export function SheetImport({ subjectId, ticks, onSubject, onClose, refresh }: {
  subjectId: string;
  ticks: Tick[];
  onSubject: (id: string) => void;
  onClose: () => void;
  refresh: () => Promise<void>;
}) {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setMessage(null);
    const reads = readSheets(await file.text());
    const bad = reads.find((r) => r.problem);
    if (bad) { setPlans(null); setMessage(bad.problem!); return; }
    const next = reads.map((read) => {
      const id = read.subjectId ?? subjectId;
      const items = planImport(subjectById(id)!, read.rows);
      return { subject: id, items, never: read.rows.filter((r) => !r.last).length, toWrite: ticksToWrite(items, lastRevised(ticks, id)) };
    });
    if (next.length === 1 && next[0]!.subject !== subjectId) onSubject(next[0]!.subject);
    setPlans(next);
  };

  const total = plans ? plans.reduce((n, p) => n + p.toWrite.length, 0) : 0;

  const save = async () => {
    if (!plans) return;
    let n = 0;
    for (const p of plans) n += await importTicks(db, p.subject, p.toWrite);
    await refresh();
    sync.soon();
    setPlans(null);
    setMessage(`Imported ${plural(n, "topic")} as revised.`);
  };

  return (
    <section className="panel sheet-import" aria-labelledby="import-title">
      <div className="panel-head"><h2 id="import-title">Import from your Sheet</h2></div>
      <p className="muted">
        Choose the import file Claude made for you, or in Google Sheets open one subject’s tab, then File → Download → Comma-separated values (.csv), and choose that file.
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
      {plans && (
        <>
          {plans.map((plan) => {
            const spec = subjectById(plan.subject)!;
            const unmatched = plan.items.filter((i) => !i.codes.length).length;
            return (
              <div key={plan.subject} className="import-subject">
                <h3>{spec.name}</h3>
                <p data-testid="import-summary">
                  {spec.fullName}: {plural(plan.items.length, "row")} with a date, {plural(plan.toWrite.length, "topic")} to mark revised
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
              </div>
            );
          })}
          <div className="row">
            <button className="primary" disabled={!total} onClick={() => void save()}>Import {plural(total, "topic")}</button>
            <button onClick={() => setPlans(null)}>Cancel</button>
          </div>
        </>
      )}
    </section>
  );
}
