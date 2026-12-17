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
/** Records from the server this copy of the app could not read, kept to try again after an update (review 006, M1). */
const HELD = "sync.held";
/**
 * Bumped to make every device fetch everything again once. Version 1: earlier
 * copies of the app skipped records they could not read and moved past them
 * (review 006, M1), so some devices are missing records the server has.
 * Fetching again is harmless: records already here are ignored.
 */
export const RESCAN_VERSION = 1;
const RESCAN = "sync.rescan";

export interface SyncReport {
  sent: number;
  received: number;
  rejected: number;
  /** Records from the server this version of the app cannot read yet. */
  held: number;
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
  const report: SyncReport = { sent: 0, received: 0, rejected: 0, held: 0 };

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

  // 2. Receive. Records this copy cannot read are kept, never skipped, so the
  // sync position can move on without losing them; each sync tries them again.
  let held = (await getMeta<unknown[]>(db, HELD)) ?? [];
  if (held.length) {
    const retry = await applyRemote(db, held);
    report.received += retry.added;
    held = retry.unreadable;
    await setMeta(db, HELD, held);
  }
  if (((await getMeta<number>(db, RESCAN)) ?? 0) < RESCAN_VERSION) {
    await setMeta(db, AFTER, 0);
    await setMeta(db, RESCAN, RESCAN_VERSION);
  }
  let after = (await getMeta<number>(db, AFTER)) ?? 0;
  for (;;) {
    const page = await call<{ records: unknown[]; last: number; more: boolean }>(fetcher, `/api/sync/pull?after=${after}`);
    const { added, unreadable } = await applyRemote(db, page.records);
    report.received += added;
    if (unreadable.length) {
      const ids = new Set(held.map((r) => (r as { id?: unknown })?.id));
      held = [...held, ...unreadable.filter((r) => !ids.has((r as { id?: unknown })?.id))];
      await setMeta(db, HELD, held);
    }
    after = page.last;
    await setMeta(db, AFTER, after);
    if (!page.more) break;
  }
  report.held = held.length;

  await setMeta(db, LAST_OK, now);
  return report;
}

export const lastSynced = (db: EntelechyDb) => getMeta<number>(db, LAST_OK);
export const rejectedRecords = (db: EntelechyDb) => getMeta<{ id: string; problem: string }[]>(db, REJECTED);
export const heldRecords = async (db: EntelechyDb) => ((await getMeta<unknown[]>(db, HELD)) ?? []).length;
/** Dan has seen the rejected records; clears the list (the records stay on this device). */
export const clearRejected = (db: EntelechyDb) => setMeta(db, REJECTED, []);

export interface PairedDevice { id: string; name: string; createdAt: number; lastSeenAt: number; revokedAt: number | null }

/** Every device ever paired, and which one this is (review 006, M2). */
export async function listDevices(fetcher: Fetch): Promise<{ devices: PairedDevice[]; me: string }> {
  const [{ devices }, { device }] = await Promise.all([
    call<{ devices: PairedDevice[] }>(fetcher, "/api/devices"),
    call<{ device: { id: string } }>(fetcher, "/api/me"),
  ]);
  return { devices, me: device.id };
}

/** Cuts a device off: its cookie stops working at once. Pairing it again needs the passphrase. */
export async function revokeDevice(fetcher: Fetch, id: string): Promise<boolean> {
  return (await call<{ revoked: boolean }>(fetcher, `/api/devices/${id}/revoke`, { method: "POST" })).revoked;
}
