/**
 * Sets up the iPhone Shortcut that sends sleep, steps and resting heart rate
 * (D-084). Plain on purpose: screens for health wait for their design.
 */
import { useCallback, useEffect, useState } from "react";
import type { Health } from "../../../shared/src/health";
import { loadHealth } from "../db/health";
import { db, onNewRecords, useSyncStatus } from "../state";
import { duration, timeOfDay } from "./format";

interface KeyStatus { createdAt: number; lastAt: number | null; note: string | null }

async function ask<T>(method: "GET" | "POST" | "DELETE"): Promise<T> {
  const res = await fetch("/api/iphone/key", { method });
  if (!res.ok) throw new Error(`The server answered ${res.status}. Try again.`);
  return (await res.json()) as T;
}
const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });
const when = (at: number) => `${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" }).format(at)}, ${timeOfDay(at)}`;

function latest(h: Health): string {
  const night = h.nights.at(-1);
  const steps = h.steps.at(-1);
  const pulse = h.pulse.at(-1);
  return [
    night && `${night.bedOnly ? "In bed" : "Asleep"} ${duration(night.ms)} (${shortDay(night.on)})`,
    steps && `${steps.steps.toLocaleString("en-GB")} steps (${shortDay(steps.on)})`,
    pulse && `Resting heart rate ${pulse.bpm} (${shortDay(pulse.on)})`,
  ].filter(Boolean).join(" · ");
}

export function HealthPanel() {
  const paired = useSyncStatus().state !== "unpaired";
  const [status, setStatus] = useState<KeyStatus | null | undefined>(undefined);
  const [key, setKey] = useState<string | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => ask<{ key: KeyStatus | null }>("GET").then((r) => setStatus(r.key), () => undefined), []);
  useEffect(() => {
    if (!paired) return;
    void load();
    const read = () => { void loadHealth(db).then(setHealth); void load(); };
    const stop = onNewRecords(read);
    // Dan comes back here from Shortcuts to see whether it worked.
    window.addEventListener("focus", read);
    return () => { stop(); window.removeEventListener("focus", read); };
  }, [paired, load]);
  if (!paired || status === undefined) return null;

  const run = async (work: () => Promise<void>) => {
    setError(null);
    setAsking(false);
    try { await work(); await load(); } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
  };
  const make = () => run(async () => { setKey((await ask<{ key: string }>("POST")).key); });
  const copy = async (what: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(what); } catch { setError("Copying was blocked. Press and hold the text to copy it."); }
  };
  const address = `${location.origin}/api/iphone`;
  const figures = health && latest(health);

  return (
    <section className="panel" aria-labelledby="health-title">
      <h2 id="health-title">iPhone health</h2>
      <p className="muted">A Shortcut on your iPhone can send your sleep, steps and resting heart rate. Its key can only add those, never read anything, and Nexus doesn’t see them.</p>
      {figures && <p data-testid="health-latest">{figures}</p>}
      {status && <p className="muted" role="status">{status.lastAt ? `Last heard from your iPhone ${when(status.lastAt)}. ${status.note}` : "Nothing has arrived yet."}</p>}
      {key && (
        <>
          <p>Copy these into the Shortcut now. The key is shown only this once.</p>
          {([["address", address], ["key", key]] as const).map(([what, text]) => (
            <p key={what}><code data-testid={`health-${what}`} style={{ overflowWrap: "anywhere", userSelect: "all" }}>{text}</code>{" "}
              <button onClick={() => void copy(what, text)}>{copied === what ? "Copied" : `Copy ${what}`}</button></p>
          ))}
        </>
      )}
      <details open={key !== null || undefined}>
        <summary>How to set it up</summary>
        <ol>
          <li>Open this page on your iPhone and make a key. Then make a new shortcut in Shortcuts.</li>
          <li>Add <b>Find Health Samples</b>. Choose Steps, Start Date in the last 7 days, and Group by Day. If you wear a watch, also add the filter Source is your watch, so steps aren’t counted twice.</li>
          <li>Add <b>Repeat with Each</b>, and inside it a <b>Text</b> that reads <code>steps | Start Date | Value</code>. Type the word and the bars; pick Start Date and Value from Repeat Item.</li>
          <li>After End Repeat, add <b>Get Contents of URL</b> with the address. Set Method to POST and Request Body to JSON, with two text fields: <code>key</code> is your key, and <code>data</code> is Repeat Results.</li>
          <li>Do 2 to 4 again below it for Sleep, in the last 3 days with no grouping. Its Text reads <code>sleep | Start Date | End Date | Value</code>.</li>
          <li>Only if you wear a watch, do it once more for Resting Heart Rate, in the last 7 days with no grouping: <code>heart | Start Date | Value</code>. Without a watch it finds nothing and stops the shortcut.</li>
          <li>Press play and choose Always Allow. Come back here to see what arrived.</li>
          <li>Tap Automation in the shortcut, choose App, and pick one you open every morning. Turn off Confirm Before Run. The iPhone locks health data while it is locked, so opening an app works where a set time often won’t.</li>
        </ol>
      </details>
      <div className="row">
        {asking ? (
          <>
            <button className="danger" onClick={() => void make()}>Replace the key</button>
            <button className="danger" onClick={() => void run(async () => { await ask("DELETE"); setKey(null); })}>Turn off</button>
            <button className="link" onClick={() => setAsking(false)}>Cancel</button>
          </>
        ) : status ? <button onClick={() => setAsking(true)}>Replace or turn off</button> : <button className="primary" onClick={() => void make()}>Make a key</button>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
