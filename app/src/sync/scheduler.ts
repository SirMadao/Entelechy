/**
 * When to sync: on opening, shortly after every change, when the device comes
 * back online, and every minute while the app is visible. Only one sync runs
 * at a time; a request during a sync runs once more after it.
 */
import type { EntelechyDb } from "../db/db";
import { NotPairedError, syncOnce, type Fetch, type SyncReport } from "./client";

export type SyncStatus =
  | { state: "idle"; lastOk: number | null; report: SyncReport | null }
  | { state: "syncing"; lastOk: number | null; report: SyncReport | null }
  | { state: "offline" | "error"; lastOk: number | null; report: SyncReport | null; message: string }
  | { state: "unpaired"; lastOk: number | null; report: null };

/** How long after opening the app the first sync waits. */
export const FIRST_SYNC_DELAY_MS = 1500;

export class SyncScheduler {
  private running = false;
  private again = false;
  /** Callers waiting on the queued re-run. */
  private waiting: (() => void)[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<(s: SyncStatus) => void>();
  status: SyncStatus = { state: "idle", lastOk: null, report: null };

  constructor(private db: EntelechyDb, private fetcher: Fetch) {}

  subscribe(fn: (s: SyncStatus) => void): () => void {
    this.listeners.add(fn);
    fn(this.status);
    return () => this.listeners.delete(fn);
  }

  private set(s: SyncStatus) {
    this.status = s;
    for (const fn of this.listeners) fn(s);
  }

  /** Ask for a sync soon (debounced, so a burst of changes syncs once). */
  soon(delayMs = 1500) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.now(), delayMs);
  }

  /**
   * Syncs now. If a sync is already running, this waits for one more run
   * after it, so changes made just before the call are included either way.
   */
  async now(): Promise<void> {
    if (this.running) {
      this.again = true;
      return new Promise<void>((resolve) => this.waiting.push(resolve));
    }
    this.running = true;
    const lastOk = this.status.lastOk;
    this.set({ state: "syncing", lastOk, report: this.status.state === "unpaired" ? null : this.status.report });
    try {
      const report = await syncOnce(this.db, this.fetcher);
      this.set({ state: "idle", lastOk: Date.now(), report });
    } catch (err) {
      if (err instanceof NotPairedError) this.set({ state: "unpaired", lastOk, report: null });
      else if (typeof navigator !== "undefined" && !navigator.onLine) this.set({ state: "offline", lastOk, report: null, message: "Offline: changes are saved and will sync later" });
      else this.set({ state: "error", lastOk, report: null, message: err instanceof Error ? err.message : String(err) });
    } finally {
      this.running = false;
      if (this.again) {
        this.again = false;
        const waiting = this.waiting.splice(0);
        void this.now().then(() => waiting.forEach((w) => w()));
      }
    }
  }

  /** Starts the automatic triggers. Returns a function that stops them. */
  start(): () => void {
    const onOnline = () => void this.now();
    const onVisible = () => {
      if (document.visibilityState === "visible") void this.now();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisible);
    const every = setInterval(() => {
      if (document.visibilityState === "visible") void this.now();
    }, 60_000);
    // Let the screen read this device's own data first; a sync started at once
    // writes to the same store and holds those reads back (Dan saw a blank Academy).
    const first = setTimeout(() => void this.now(), FIRST_SYNC_DELAY_MS);
    return () => {
      clearTimeout(first);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(every);
    };
  }
}
