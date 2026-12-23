/**
 * The device's own database (IndexedDB through Dexie, D-048).
 *
 * - `records`: every record this device knows, its own and other devices'.
 *   Never edited or deleted (D-029).
 * - `outbox`: IDs of this device's records not yet accepted by the server.
 * - `meta`: small settings, such as this device's ID and the sync position.
 *
 * Nothing else in the app opens IndexedDB: all writes go through ./write.ts.
 */
import Dexie, { type EntityTable } from "dexie";
import type { EntRecord } from "../../../shared/src/records";

export interface OutboxEntry {
  id: string;
}

export interface MetaEntry {
  key: string;
  value: unknown;
}

export type EntelechyDb = Dexie & {
  records: EntityTable<EntRecord, "id">;
  outbox: EntityTable<OutboxEntry, "id">;
  meta: EntityTable<MetaEntry, "key">;
};

export function openDb(name = "entelechy"): EntelechyDb {
  const db = new Dexie(name) as EntelechyDb;
  // Version 1. Changing the schema means adding db.version(2) below, never editing this.
  db.version(1).stores({
    records: "id, kind, ref, [kind+ref], createdAt",
    outbox: "id",
    meta: "key",
  });
  return db;
}

/**
 * Every record of these kinds. Use this instead of `anyOf`, which steps through
 * the records one at a time and is slow with a year of them. Not wrapped in a
 * transaction of its own, so that live queries asking for the same kind share
 * one read; a save landing between two kinds runs the live query again.
 */
export const byKind = async (db: EntelechyDb, kinds: readonly EntRecord["kind"][]): Promise<EntRecord[]> =>
  (await Promise.all([...new Set(kinds)].sort().map((kind) => db.records.where("kind").equals(kind).toArray()))).flat();
