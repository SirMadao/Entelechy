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

export function useSyncStatus(): SyncStatus {
  const [s, setS] = useState<SyncStatus>(sync.status);
  useEffect(() => sync.subscribe(setS), []);
  return s;
}
