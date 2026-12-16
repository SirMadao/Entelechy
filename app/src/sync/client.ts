/**
 * The device side of sync: send this device's new records, then fetch
 * everything the server has that this device hasn't seen (R4/R7, D-048).
 * Safe to run at any time and as often as wanted; nothing is lost offline.
 */
import type { EntelechyDb } from "../db/db";
import { applyRemote, deviceId, getMeta, markSent, pending, setMeta } from "../db/write";

export type Fetch = (path: string, init?: RequestInit) => Promise<Response>;

const AFTER = "sync.after";
const REJECTED = "sync.rejected";
const LAST_OK = "sync.lastOk";

export interface SyncReport {
  sent: number;
  received: number;
  rejected: number;
}

export class NotPairedError extends Error {
  constructor() {
    super("This device is not paired yet");
  }
}

async function call<T>(fetcher: Fetch, path: string, init?: RequestInit): Promise<T> {
  const res = await fetcher(path, { credentials: "same-origin", ...init });
  if (res.status === 401) throw new NotPairedError();
  if (!res.ok) throw new Error(`${path} failed: ${res.status}`);
  return (await res.json()) as T;
}

/** Pairs this device using the passphrase Dan set on the server. */
export async function pairDevice(db: EntelechyDb, fetcher: Fetch, name: string, passphrase: string): Promise<void> {
  const res = await fetcher("/api/pair", {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ deviceId: await deviceId(db), name, passphrase }),
  });
  if (!res.ok) throw new Error(((await res.json()) as { error?: string }).error ?? `pairing failed: ${res.status}`);
}

export async function syncOnce(db: EntelechyDb, fetcher: Fetch, now = Date.now()): Promise<SyncReport> {
  const report: SyncReport = { sent: 0, received: 0, rejected: 0 };

  // 1. Send. Accepted records leave the outbox; rejected ones are set aside to show Dan, not retried forever.
  for (;;) {
    const batch = await pending(db, 500);
    if (batch.length === 0) break;
    const r = await call<{ accepted: string[]; rejected: { id: string; problem: string }[] }>(fetcher, "/api/sync/push", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ records: batch }),
    });
    await markSent(db, r.accepted);
    const rejectedIds = r.rejected.map((x) => x.id).filter((id) => typeof id === "string");
    if (rejectedIds.length) {
      const kept = (await getMeta<{ id: string; problem: string }[]>(db, REJECTED)) ?? [];
      await setMeta(db, REJECTED, [...kept, ...r.rejected]);
      await markSent(db, rejectedIds);
    }
    report.sent += r.accepted.length;
    report.rejected += r.rejected.length;
    if (r.accepted.length + rejectedIds.length === 0) break; // nothing moved; avoid looping
  }

  // 2. Receive.
  let after = (await getMeta<number>(db, AFTER)) ?? 0;
  for (;;) {
    const page = await call<{ records: unknown[]; last: number; more: boolean }>(fetcher, `/api/sync/pull?after=${after}`);
    const { added } = await applyRemote(db, page.records);
    report.received += added;
    after = page.last;
    await setMeta(db, AFTER, after);
    if (!page.more) break;
  }

  await setMeta(db, LAST_OK, now);
  return report;
}

export const lastSynced = (db: EntelechyDb) => getMeta<number>(db, LAST_OK);
export const rejectedRecords = (db: EntelechyDb) => getMeta<{ id: string; problem: string }[]>(db, REJECTED);
