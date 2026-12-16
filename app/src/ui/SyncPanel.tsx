import { useState } from "react";
import { pairDevice } from "../sync/client";
import { db, sync, useSyncStatus } from "../state";
import { timeOfDay } from "./format";

function guessName(): string {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Windows/.test(ua)) return "PC";
  return "This device";
}

export function SyncPanel() {
  const status = useSyncStatus();
  const [name, setName] = useState(guessName);
  const [pass, setPass] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (status.state === "unpaired") {
    return (
      <section className="panel" aria-labelledby="pair-title">
        <h2 id="pair-title">Pair this device</h2>
        <p className="muted">Your timer works without this. Pairing lets it sync with your other devices.</p>
        <form
          className="row"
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
          <input aria-label="Device name" placeholder="Device name" value={name} onChange={(e) => setName(e.target.value)} />
          <input aria-label="Passphrase" placeholder="Passphrase" type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} />
          <button className="primary" disabled={busy || !pass}>Pair</button>
        </form>
        {error && <p className="error" role="alert">{error}</p>}
      </section>
    );
  }

  const text =
    status.state === "syncing" ? "Syncing…"
    : status.state === "offline" || status.state === "error" ? status.message
    : status.lastOk ? `Synced ${timeOfDay(status.lastOk)}` : "Not synced yet";
  return (
    <footer className="sync">
      <span className={status.state === "error" ? "error" : "muted"}>{text}</span>
      <button className="link" onClick={() => void sync.now()}>Sync now</button>
    </footer>
  );
}
