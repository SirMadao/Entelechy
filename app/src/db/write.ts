/**
 * The one way data is written on a device (lesson from Euly's reviews).
 *
 * A new record and its outbox entry are saved in one transaction, so a record
 * can never exist without being queued for sync, or be queued twice.
 * Records arriving from the server are saved only if not already known, so
 * receiving the same record twice changes nothing.
 */
import { newId } from "../../../shared/src/ids";
import { validateRecord, type EntRecord, type RecordBodies, type RecordKind } from "../../../shared/src/records";
import type { EntelechyDb } from "./db";

const DEVICE_ID = "deviceId";

/** This device's ID, made the first time it is asked for. */
export async function deviceId(db: EntelechyDb): Promise<string> {
  return db.transaction("rw", db.meta, async () => {
    const existing = await db.meta.get(DEVICE_ID);
    if (typeof existing?.value === "string") return existing.value;
    const id = newId();
    await db.meta.put({ key: DEVICE_ID, value: id });
    return id;
  });
}

/**
 * Saves a new record made on this device and queues it for sync.
 * `check`, if given, runs inside the transaction with the record's existing
 * siblings (same kind and ref) and can refuse the write by throwing.
 */
export async function write<K extends RecordKind>(
  db: EntelechyDb,
  kind: K,
  ref: string,
  body: RecordBodies[K],
  opts: { now?: number; check?: (siblings: EntRecord[]) => void } = {},
): Promise<EntRecord<K>> {
  const device = await deviceId(db);
  const now = opts.now ?? Date.now();
  const record = { id: newId(now), kind, ref, deviceId: device, createdAt: now, body } as EntRecord<K>;
  const valid = validateRecord(record);
  if (!valid.ok) throw new Error(`Refusing to save an invalid ${kind} record: ${valid.problem}`);
  await db.transaction("rw", db.records, db.outbox, async () => {
    if (opts.check) opts.check(await db.records.where({ kind, ref }).toArray());
    await db.records.add(record);
    await db.outbox.add({ id: record.id });
  });
  return record;
}

/**
 * Saves records received from the server. Returns how many were new, and the
 * ones this copy of the app cannot read (usually a kind added in a newer
 * version), so the caller can keep them and try again after an update.
 */
export async function applyRemote(db: EntelechyDb, incoming: unknown[]): Promise<{ added: number; invalid: number; unreadable: unknown[] }> {
  const valid: EntRecord[] = [];
  const unreadable: unknown[] = [];
  for (const r of incoming) {
    const v = validateRecord(r);
    if (v.ok) valid.push(v.record);
    else unreadable.push(r);
  }
  const invalid = unreadable.length;
  let added = 0;
  await db.transaction("rw", db.records, async () => {
    const known = new Set((await db.records.bulkGet(valid.map((r) => r.id))).filter(Boolean).map((r) => r!.id));
    const fresh = valid.filter((r) => !known.has(r.id));
    await db.records.bulkAdd(fresh);
    added = fresh.length;
  });
  return { added, invalid, unreadable };
}

/** Records waiting to be sent, oldest first. */
export async function pending(db: EntelechyDb, limit = 500): Promise<EntRecord[]> {
  const ids = (await db.outbox.toArray()).map((o) => o.id).sort().slice(0, limit);
  const records = await db.records.bulkGet(ids);
  return records.filter((r): r is EntRecord => r !== undefined);
}

/** Removes records from the outbox once the server has accepted them. */
export async function markSent(db: EntelechyDb, ids: string[]): Promise<void> {
  await db.outbox.bulkDelete(ids);
}

export async function getMeta<T>(db: EntelechyDb, key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined;
}

export async function setMeta(db: EntelechyDb, key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}
