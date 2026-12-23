/** The app's single database and sync scheduler, plus small React hooks over them. */
import { liveQuery } from "dexie";
import { useEffect, useState } from "react";
import { openDb } from "./db/db";
import { sendPictures } from "./db/pictures";
import { SyncScheduler, type SyncStatus } from "./sync/scheduler";

export const db = openDb();
export const sync = new SyncScheduler(db, (path, init) => fetch(path, init));
// Pictures follow the records, once each sync has gone through (D-088).
sync.subscribe((s) => { if (s.state === "idle" && s.lastOk) void sendPictures().catch((err: unknown) => console.error("Could not send pictures", err)); });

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
 * Calls `fn` when this device has records it did not have at the last call,
 * whether a sync brought them or they were written here (by another screen, tab
 * or Nexus), so it works offline too. Records are only ever added, so the same
 * number means nothing changed and no screen rereads for nothing. The first call
 * comes from a count of its own, because a live query waits for a timer to start.
 */
export function onNewRecords(fn: () => void): () => void {
  let seen: number | null = null;
  let live = true;
  const count = (n: number) => {
    if (!live || n === seen) return;
    seen = n;
    fn();
  };
  const failed = (err: unknown) => console.error("Could not watch for new records", err);
  db.records.count().then((n) => { if (seen === null) count(n); }, failed);
  const sub = liveQuery(() => db.records.count()).subscribe({ next: count, error: failed });
  return () => { live = false; sub.unsubscribe(); };
}

export function useSyncStatus(): SyncStatus {
  const [s, setS] = useState<SyncStatus>(sync.status);
  useEffect(() => sync.subscribe(setS), []);
  return s;
}
