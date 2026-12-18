import "./DevicePanels.css";
import { useCallback, useEffect, useState } from "react";
import { listDevices, revokeDevice, type PairedDevice } from "../sync/client";
import { sync, useSyncStatus } from "../state";
import { timeOfDay } from "./format";

const when = (at: number) => `${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" }).format(at)}, ${timeOfDay(at)}`;

/** Paired devices, with Revoke for a lost or old one (review 006, M2). */
export function DevicesPanel() {
  const status = useSyncStatus();
  const [list, setList] = useState<{ devices: PairedDevice[]; me: string } | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const paired = status.state !== "unpaired";

  const load = useCallback(async () => {
    try {
      setList(await listDevices((p, i) => fetch(p, i)));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);
  useEffect(() => { if (paired) void load(); }, [paired, load]);
  if (!paired) return null;

  const revoke = async (d: PairedDevice) => {
    setAsking(null);
    try {
      await revokeDevice((p, i) => fetch(p, i), d.id);
      if (d.id === list?.me) await sync.now();
      else await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const active = (list?.devices ?? []).filter((d) => d.revokedAt === null);
  return (
    <section className="panel devices" aria-labelledby="devices-title">
      <h2 id="devices-title">Paired devices</h2>
      <p className="muted">Each of these can read and change everything, including your Google Calendar. Revoke one you have lost or no longer use; it would need the passphrase to pair again.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <ul className="device-list">
        {active.map((d) => (
          <li data-current={d.id === list?.me} key={d.id} data-testid="device-row">
            <span><strong>{d.name}</strong>{d.id === list?.me && <span className="muted"> · this device</span>}</span>
            <span className="muted">Last seen {when(d.lastSeenAt)}</span>
            {asking === d.id ? (
              <span className="row">
                <button className="danger" onClick={() => void revoke(d)}>{d.id === list?.me ? "Revoke this device" : `Revoke ${d.name}`}</button>
                <button className="link" onClick={() => setAsking(null)}>Cancel</button>
              </span>
            ) : (
              <button className="link" onClick={() => setAsking(d.id)}>Revoke</button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
