/**
 * Academy's link to Dan's revision Sheet (D-064). Plain on purpose: ChatGPT
 * owns the design. Hidden on a device that is offline or not paired.
 */
import { useCallback, useEffect, useState } from "react";
import { CONNECT_RESULT, connectGoogle, linkSheet, sheetStatus, syncSheet, unlinkSheet, type SheetResult, type SheetStatus } from "../google";
import { sync } from "../state";

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const said = (r: SheetResult) =>
  !r.ran ? "A sync is already running."
    : r.ticked || r.removed || r.written
      ? `${plural(r.ticked, "topic")} ticked from the Sheet${r.removed ? `, ${plural(r.removed, "tick")} corrected` : ""}, ${plural(r.written, "row")} updated in the Sheet.`
      : "Already up to date.";

export function SheetPanel() {
  const [status, setStatus] = useState<SheetStatus | null>(null);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => sheetStatus().then((s) => { setStatus(s); return s; }), []);
  /** Runs one action, then shows where things stand and fetches any new ticks. */
  const run = useCallback(async (work: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    try {
      setNote(await work());
      await sync.now();
    } catch (err) {
      setNote(null);
      setError(err instanceof Error ? err.message : String(err));
    }
    await load().catch(() => undefined);
    setBusy(false);
  }, [load]);

  useEffect(() => {
    const result = /[?&]google=([a-z-]+)/.exec(location.hash)?.[1];
    if (result) {
      if (result === "connected") setNote("Google connected.");
      else setError(CONNECT_RESULT[result] ?? null);
      history.replaceState(null, "", "#/academy");
    }
    // Opening Academy checks the Sheet at once, rather than at the next minute's sync.
    load().then((s) => { if (s.sheet && s.allowed) void run(async () => { await syncSheet(); return null; }); }, () => undefined);
  }, [load, run]);

  if (!status?.configured) return null;
  const { sheet, allowed } = status;
  const problem = error ?? (sheet && allowed ? sheet.problem : null);
  return (
    <section className="panel" aria-labelledby="sheet-title">
      <div className="panel-head"><h2 id="sheet-title">Google Sheet</h2></div>
      {!allowed ? (
        <>
          <p className="muted small">Keep these ticks and your revision Sheet in step. Google needs you to sign in {status.connected ? "again " : ""}and tick the Google Sheets box.</p>
          <button onClick={() => void connectGoogle("academy").catch((e: Error) => setError(e.message))}>Sign in to Google</button>
        </>
      ) : !sheet ? (
        <>
          <p className="muted small">Paste your revision Sheet's link. A tick here sets Last Reviewed and adds 1 to # of Reviews; a new date there ticks the topic here.</p>
          <form className="row" onSubmit={(e) => { e.preventDefault(); void run(async () => said(await linkSheet(url))); }}>
            <input type="url" required aria-label="Google Sheet link" placeholder="https://docs.google.com/spreadsheets/…" value={url} onChange={(e) => setUrl(e.target.value)} />
            <button className="primary" disabled={busy}>{busy ? "Linking…" : "Link Sheet"}</button>
          </form>
        </>
      ) : (
        <>
          <p className="muted small">
            <a href={sheet.url} target="_blank" rel="noreferrer">{sheet.title}</a>
            {sheet.lastOk ? ` · synced ${new Date(sheet.lastOk).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}` : ""}
          </p>
          <div className="row">
            <button disabled={busy} onClick={() => void run(async () => said(await syncSheet()))}>{busy ? "Syncing…" : "Sync now"}</button>
            <button className="link" disabled={busy} onClick={() => void run(async () => { await unlinkSheet(); return "Sheet unlinked. Nothing was deleted from either side."; })}>Unlink</button>
          </div>
          {sheet.skipped.length > 0 && (
            <details className="small"><summary>{plural(sheet.skipped.length, "row")} not synced</summary><ul>{sheet.skipped.map((s) => <li key={s}>{s}</li>)}</ul></details>
          )}
        </>
      )}
      {note && <p className="small" role="status">{note}</p>}
      {problem && <p className="error" role="alert">{problem}</p>}
    </section>
  );
}
