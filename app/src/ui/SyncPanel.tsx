import { liveQuery } from "dexie";
import "./SyncFeedback.css";
import { useEffect, useState } from "react";
import { pairDevice } from "../sync/client";
import { db, sync, useSyncStatus } from "../state";
import { useAttention } from "./AttentionPanel";
import { timeOfDay } from "./format";

function guessName(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Windows/.test(ua)) return "PC";
  return "This device";
}

/** Pairing form, shown on the Device page until this device is paired. */
export function PairPanel() {
  const status = useSyncStatus();
  const [name, setName] = useState(guessName);
  const [pass, setPass] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (status.state !== "unpaired") return null;
  return (
    <section className="panel" aria-labelledby="pair-title">
      <h2 id="pair-title">Pair this device</h2>
      <p className="muted">Everything works without this. Pairing lets this device sync with your others.</p>
      <form
        className="row pair-fields"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await pairDevice(db, (p, i) => fetch(p, i), name, pass);
            setPass("");
            await navigator.storage?.persist?.();
            await sync.now();
          } catch (err) {
            setError(err instanceof Error ? err.message : String(err));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>Device name<input aria-label="Device name" placeholder="Device name" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Passphrase<input aria-label="Passphrase" placeholder="Passphrase" type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} /></label>
        <button className="primary" disabled={busy || !pass}>Pair</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

/** One line under every page: sync state and a way to sync now or pair. */
export function SyncFooter() {
  const status = useSyncStatus();
  const [attention] = useAttention();
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const sub = liveQuery(() => db.outbox.count()).subscribe(n => setPending(n > 0));
    return () => sub.unsubscribe();
  }, []);
  const retry = status.state === "error" || status.state === "offline";
  const local = pending ? "Saved on this device · " : "";
  const text =
    status.state === "unpaired" ? "This device is not paired yet"
    : status.state === "syncing" ? "Syncing…"
    : status.state === "offline" ? local + "Offline · Will sync when online"
    : status.state === "error" ? local + "Sync failed"
    : status.lastOk ? `Synced ${timeOfDay(status.lastOk)}` : "Not synced yet";
  return (
    <footer className="foot">
      <span className={status.state === "error" ? "error" : undefined} role="status">{text}{retry && " · "}{retry && <button className="link" onClick={() => void sync.now()}>Retry</button>}</span>
      {!!attention?.count && <a className="cyan" href="#/device" data-testid="attention-link">{attention.count === 1 ? "1 thing needs attention" : `${attention.count} things need attention`}</a>}
      {status.state === "unpaired"
        ? <a className="cyan" href="#/device">Pair this device</a>
        : !retry && <button className="link" onClick={() => void sync.now()}>Sync now</button>}
    </footer>
  );
}
