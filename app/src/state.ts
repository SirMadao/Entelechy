/** The app's single database and sync scheduler, plus small React hooks over them. */
import { useEffect, useState } from "react";
import { openDb } from "./db/db";
import { SyncScheduler, type SyncStatus } from "./sync/scheduler";

export const db = openDb();
export const sync = new SyncScheduler(db, (path, init) => fetch(path, init));

/** The current time, updated every `ms` while mounted. */
export function useNow(ms = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/**
 * Calls `fn` after a sync, but only when this device has records it did not have
 * at the last call. Records are only ever added, so the same number means nothing
 * changed; without this, every screen reread and reworked everything each minute.
 */
export function onNewRecords(fn: () => void): () => void {
  let seen: number | null = null;
  let live = true;
  const stop = sync.subscribe((s) => {
    if (s.state !== "idle") return;
    void db.records.count().then((n) => {
      if (!live || n === seen) return;
      seen = n;
      fn();
    }).catch(() => { if (live) fn(); });
  });
  return () => { live = false; stop(); };
}

export function useSyncStatus(): SyncStatus {
  const [s, setS] = useState<SyncStatus>(sync.status);
  useEffect(() => sync.subscribe(setS), []);
  return s;
}
