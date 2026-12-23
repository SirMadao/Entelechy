import "./BackupTools.css";
import { useState } from "react";
import { dayKey } from "../../../shared/src/day";
import { markExported } from "../db/attention";
import { exportAll, restore } from "../db/backup";
import { picturesForExport, restorePictures } from "../db/pictures";
import { db, sync } from "../state";

const plural = (n: number) => `${n} picture${n === 1 ? "" : "s"}`;

/** Export everything to a file, and restore from one (R4/R7). */
export function DataPanel() {
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);

  const download = async () => {
    const { pictures, missing } = await picturesForExport(db);
    const file = await exportAll(db, Date.now(), pictures);
    const blob = new Blob([JSON.stringify(file, null, 1)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `entelechy-export-${dayKey(Date.now())}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    await markExported(db);
    setMessage({ text: `Exported ${file.records.length} records${pictures.length ? ` and ${plural(pictures.length)}` : ""}.${missing ? ` Left out ${plural(missing)} that could not be fetched. Export again when online.` : ""}`, error: missing > 0 });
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
      await restorePictures(r.pictures);
      setMessage({ text: `Restored: ${r.added} records added, ${r.alreadyHad} already here.${r.pictures.length ? ` ${plural(r.pictures.length)} restored.` : ""}`, error: false });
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
