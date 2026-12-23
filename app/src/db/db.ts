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

/** The records of each kind as last read, and a read still under way. */
interface Kept { rows?: EntRecord[]; reading?: Promise<EntRecord[]> }
const kept = new WeakMap<EntelechyDb, Map<EntRecord["kind"], Kept>>();

/**
 * Every record of one kind, read from storage only when there are new ones.
 * Records are only ever added (D-029), so the same number means the same
 * records. The count is always asked for: it notices another tab's writes, and
 * it is what makes a live query run again when a record of this kind arrives.
 * Inside a transaction the store is read directly, because what it sees might
 * still be undone.
 */
async function rowsOf(db: EntelechyDb, kind: EntRecord["kind"]): Promise<EntRecord[]> {
  const rows = () => db.records.where("kind").equals(kind);
  if (Dexie.currentTransaction) return rows().toArray();
  let kinds = kept.get(db);
  if (!kinds) kept.set(db, (kinds = new Map()));
  let mine = kinds.get(kind);
  if (!mine) kinds.set(kind, (mine = {}));
  const count = await rows().count();
  if (count === 0) return (mine.rows = mine.rows?.length === 0 ? mine.rows : []);
  if (mine.rows?.length === count) return mine.rows;
  // Screens opening together share one read, unless a record arrived after it began.
  const shared = await mine.reading?.catch(() => undefined);
  if (shared?.length === count) return shared;
  const reading = (mine.reading = Promise.resolve(rows().toArray()));
  try {
    const found = await reading;
    if (found.length >= (mine.rows?.length ?? 0)) mine.rows = found;
    return found;
  } finally {
    if (mine.reading === reading) delete mine.reading;
  }
}

const inOrder = (kinds: readonly EntRecord["kind"][]) => [...new Set(kinds)].sort();

/**
 * Every record of these kinds. Use this instead of `anyOf`, which steps through
 * the records one at a time and is slow with a year of them. The records are
 * shared between callers: never change one.
 */
export const byKind = async (db: EntelechyDb, kinds: readonly EntRecord["kind"][]): Promise<EntRecord[]> =>
  (await Promise.all(inOrder(kinds).map((kind) => rowsOf(db, kind)))).flat();

/**
 * A loader that works something out from the records of some kinds, and gives
 * back the very same answer until one of those kinds has a new record. Screens
 * can then tell by identity that nothing changed. `fold` must depend only on
 * the records, and callers must not change what they get.
 */
export function folded<T>(kinds: readonly EntRecord["kind"][], fold: (records: EntRecord[]) => T): (db: EntelechyDb) => Promise<T> {
  const wanted = inOrder(kinds);
  const last = new WeakMap<EntelechyDb, { rows: EntRecord[][]; value: T }>();
  return async (db) => {
    const inside = !!Dexie.currentTransaction;
    const rows = await Promise.all(wanted.map((kind) => rowsOf(db, kind)));
    const before = last.get(db);
    if (before && rows.every((r, i) => r === before.rows[i])) return before.value;
    const value = fold(rows.flat());
    if (!inside) last.set(db, { rows, value });
    return value;
  };
}
