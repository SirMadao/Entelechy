import "./BackupTools.css";
import { useState } from "react";
import { dayKey } from "../../../shared/src/day";
import { markExported } from "../db/attention";
import { exportAll, restore } from "../db/backup";
import { db, sync } from "../state";

/** Export everything to a file, and restore from one (R4/R7). */
export function DataPanel() {
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const download = async () => {
    const file = await exportAll(db);
    const blob = new Blob([JSON.stringify(file, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `entelechy-export-${dayKey(Date.now())}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    await markExported(db);
    setMessage({ text: `Exported ${file.records.length} records.`, error: false });
  };

  const upload = async (f: File | undefined) => {
    if (!f) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(await f.text());
    } catch {
      setMessage({ text: "That file is not readable JSON; nothing was restored.", error: true });
      return;
    }
    const r = await restore(db, parsed);
    if (!r.ok) setMessage({ text: r.problem, error: true });
    else {
      setMessage({ text: `Restored: ${r.added} records added, ${r.alreadyHad} already here.`, error: false });
      sync.soon(0);
    }
  };

  return (
    <section className="panel data" aria-labelledby="data-title">
      <h2 id="data-title">Your data</h2>
      <p className="muted">Export a backup of this device. Restore adds missing records without overwriting existing ones.</p>
      <div className="row">
        <button className="primary" onClick={() => void download()}>Export</button>
        <label className="button restore-file">
          Restore from file
          <input type="file" accept="application/json,.json" onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // so choosing the same file again runs again
            void upload(file);
          }} />
        </label>
      </div>
      {message && <p className={message.error ? "error" : "muted"} role="status" data-testid="data-message">{message.text}</p>}
    </section>
  );
}
