/**
 * Sets up the iPhone Shortcut that sends steps. The Worker also takes sleep and resting
 * heart rate, for the day Dan has something that records them
 * (D-084), in the style of ChatGPT's interface review.
 */
import "./HealthPanel.css";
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

function latest(h: Health): { name: string; value: string; day: string }[] {
  const night = h.nights.at(-1);
  const steps = h.steps.at(-1);
  const pulse = h.pulse.at(-1);
  return [
    ...(night ? [{ name: night.bedOnly ? "In bed" : "Asleep", value: duration(night.ms), day: shortDay(night.on) }] : []),
    ...(steps ? [{ name: "Steps", value: steps.steps.toLocaleString("en-GB"), day: shortDay(steps.on) }] : []),
    ...(pulse ? [{ name: "Resting heart rate", value: `${pulse.bpm} bpm`, day: shortDay(pulse.on) }] : []),
  ];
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
  const figures = health ? latest(health) : [];

  return (
    <section className="panel" aria-labelledby="health-title">
      <h2 id="health-title">iPhone health</h2>
      <p className="muted">A Shortcut on your iPhone can send your steps. Its key can only add health figures, never read anything, and Nexus doesn’t see them.</p>
      {figures.length > 0 && (
        <dl className="health-figures" data-testid="health-latest">
          {figures.map((f) => <div key={f.name}><dt>{f.name}</dt><dd><strong>{f.value}</strong><span>{f.day}</span></dd></div>)}
        </dl>
      )}
      {status && <p className="muted" role="status">{status.lastAt ? `Last heard from your iPhone ${when(status.lastAt)}. ${status.note}` : "Nothing has arrived with this key yet."}</p>}
      {key && (
        <>
          <p>Copy these into the Shortcut now. The key is shown only this once.</p>
          {([["address", address], ["key", key]] as const).map(([what, text]) => (
            <div className="health-copy" key={what}>
              <label>{what === "key" ? "Key" : "Address"}<input readOnly data-testid={`health-${what}`} value={text} onFocus={(e) => e.target.select()} /></label>
              <button onClick={() => void copy(what, text)}>{copied === what ? "Copied" : `Copy ${what}`}</button>
            </div>
          ))}
        </>
      )}
      <details className="health-setup" open={key !== null || undefined}>
        <summary>How to set it up</summary>
        <ol>
          <li><div>Open this page on your iPhone and make a key. Then make a new shortcut in Shortcuts.</div></li>
          <li><div>Add <b>Find Health Samples</b>. Choose Steps, Start Date in the last 7 days, and Group by Day.</div></li>
          <li><div>Add <b>Repeat with Each</b>, and inside it a <b>Text</b> that reads <code>steps | Start Date | Value</code>. Type the word and the bars; pick Start Date and Value from Repeat Item.</div></li>
          <li><div>After End Repeat, add <b>Get Contents of URL</b> with the address. Set Method to POST and Request Body to JSON, with two text fields: <code>key</code> is your key, and <code>data</code> is Repeat Results.</div></li>
          <li><div>Press play and choose Always Allow. Come back here to see what arrived.</div></li>
          <li><div>Tap Automation in the shortcut, choose App, and pick one you open every morning. Turn off Confirm Before Run. The iPhone locks health data while it is locked, so opening an app works where a set time often won’t.</div></li>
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
