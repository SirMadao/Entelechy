import { useCallback, useEffect, useState } from "react";
import { acknowledgeBroken, dismissRejected, keepBoth, keepSession, loadAttention, type Attention } from "../db/attention";
import { db, sync, useSyncStatus } from "../state";
import { duration, timeOfDay } from "./format";

const when = (at: number) => `${new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" }).format(at)} ${timeOfDay(at)}`;

/** Re-reads what needs attention after each sync. */
export function useAttention(): [Attention | null, () => Promise<void>] {
  const status = useSyncStatus();
  const [a, setA] = useState<Attention | null>(null);
  const load = useCallback(async () => setA(await loadAttention(db)), []);
  useEffect(() => { if (status.state !== "syncing") void load(); }, [status, load]);
  return [a, load];
}

/** Problems the app noticed that would otherwise lose time, XP or data silently (review 006, M3). */
export function AttentionPanel() {
  const [a, reload] = useAttention();
  if (!a || a.count === 0) return null;
  const act = (work: () => Promise<unknown>) => async () => { await work(); sync.soon(0); await reload(); };
  return (
    <section className="panel attention" aria-labelledby="attention-title" data-testid="attention">
      <h2 id="attention-title">Needs attention</h2>
      <ul className="attention-list">
        {a.held > 0 && (
          <li>
            <span>{a.held === 1 ? "1 record" : `${a.held} records`} came from a newer version of Entelechy. Reload to see {a.held === 1 ? "it" : "them"}; nothing is lost meanwhile.</span>
            <button onClick={() => location.reload()}>Reload</button>
          </li>
        )}
        {a.rejected.length > 0 && (
          <li>
            <span>
              The server refused {a.rejected.length === 1 ? "1 change" : `${a.rejected.length} changes`} from this device, so your other devices don't have {a.rejected.length === 1 ? "it" : "them"}:{" "}
              {[...new Set(a.rejected.map((r) => r.problem))].slice(0, 3).join("; ")}.
            </span>
            <button className="link" onClick={act(() => dismissRejected(db))}>Dismiss</button>
          </li>
        )}
        {a.broken.map((b) => (
          <li key={b.id}>
            <span>A focus session{b.startedAt ? ` from ${when(b.startedAt)}` : ""} has steps that don't fit together, so it isn't counted in focus or XP.</span>
            <button className="link" onClick={act(() => acknowledgeBroken(db, b.id))}>OK</button>
          </li>
        ))}
        {a.overlaps.map((o) => (
          <li key={`${o.a.id}|${o.b.id}`}>
            <span>
              Two devices timed the same {duration(o.ms)}: a session from {when(o.a.events[0]!.at)} and one from {when(o.b.events[0]!.at)}. The overlap is counted once. Keep only one?
            </span>
            <span className="row">
              <button onClick={act(() => keepSession(db, o.b.id))}>Keep the {timeOfDay(o.a.events[0]!.at)} one</button>
              <button onClick={act(() => keepSession(db, o.a.id))}>Keep the {timeOfDay(o.b.events[0]!.at)} one</button>
              <button className="link" onClick={act(() => keepBoth(db, o.a.id, o.b.id))}>Keep both</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
