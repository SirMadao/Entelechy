/**
 * Export and restore (R4/R7: one-click export; restore tested, not assumed).
 *
 * An export is every record this device knows, in one readable JSON file.
 * Because records are immutable and keyed by ID, restoring is just adding the
 * records that are missing: nothing is overwritten, so a restore can never
 * damage the data already there (unlike Euly's whole-file swap, review H1).
 * A file is restored all or nothing: one bad record refuses the whole file.
 */
import { isPictureData, isPictureId } from "../../../shared/src/pictures";
import { validateRecord, type EntRecord } from "../../../shared/src/records";
import type { EntelechyDb } from "./db";
import type { PictureCopy } from "./pictures";
import { deviceId } from "./write";

export const EXPORT_FORMAT = "entelechy-export";
export const EXPORT_VERSION = 1;

export interface ExportFile {
  format: typeof EXPORT_FORMAT;
  version: number;
  exportedAt: string;
  fromDevice: string;
  counts: Record<string, number>;
  /** SHA-256 of the sorted record IDs: shows that a restore has every record. */
  idsHash: string;
  records: EntRecord[];
  /** The pictures in notebook pages (D-088). Older files have none. */
  pictures?: PictureCopy[];
}

function countByKind(records: readonly EntRecord[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const r of records) counts[r.kind] = (counts[r.kind] ?? 0) + 1;
  return counts;
}

async function hashIds(ids: string[]): Promise<string> {
  const data = new TextEncoder().encode([...ids].sort().join("\n"));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function exportAll(db: EntelechyDb, now = Date.now(), pictures: PictureCopy[] = []): Promise<ExportFile> {
  const records = await db.records.orderBy("id").toArray();
  return {
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt: new Date(now).toISOString(),
    fromDevice: await deviceId(db),
    counts: countByKind(records),
    idsHash: await hashIds(records.map((r) => r.id)),
    records,
    ...(pictures.length ? { pictures } : {}),
  };
}

export type RestoreResult =
  | { ok: true; added: number; alreadyHad: number; counts: Record<string, number>; pictures: PictureCopy[] }
  | { ok: false; problem: string };

/** Checks a file completely, then adds its missing records in one transaction and verifies every record is present. */
export async function restore(db: EntelechyDb, file: unknown): Promise<RestoreResult> {
  const f = file as Partial<ExportFile> | null;
  if (!f || f.format !== EXPORT_FORMAT) return { ok: false, problem: "This is not an Entelechy export file" };
  if (f.version !== EXPORT_VERSION) return { ok: false, problem: `Unsupported export version ${String(f.version)}` };
  if (!Array.isArray(f.records)) return { ok: false, problem: "The file has no records" };

  const pictures = f.pictures ?? [];
  if (!Array.isArray(pictures) || !pictures.every((p) => isPictureId(p?.id) && isPictureData(p.data))) return { ok: false, problem: "A picture in the file is damaged; nothing was restored" };

  const records: EntRecord[] = [];
  for (const [i, raw] of f.records.entries()) {
    const v = validateRecord(raw);
    if (!v.ok) return { ok: false, problem: `Record ${i + 1} is damaged (${v.problem}); nothing was restored` };
    records.push(v.record);
  }
  const ids = records.map((r) => r.id);
  if (new Set(ids).size !== ids.length) return { ok: false, problem: "The file repeats a record; nothing was restored" };
  if ((await hashIds(ids)) !== f.idsHash) return { ok: false, problem: "The file is incomplete or was changed; nothing was restored" };
  const counts = countByKind(records);
  if (JSON.stringify(Object.entries(counts).sort()) !== JSON.stringify(Object.entries(f.counts ?? {}).sort())) {
    return { ok: false, problem: "The file's counts do not match its records; nothing was restored" };
  }

  let added = 0;
  await db.transaction("rw", db.records, db.outbox, async () => {
    const known = new Set((await db.records.bulkGet(ids)).filter(Boolean).map((r) => r!.id));
    const fresh = records.filter((r) => !known.has(r.id));
    await db.records.bulkAdd(fresh);
    // Every record in the file is queued, from any device and even if this
    // device already had it, so a restore can refill the server if its copy
    // was lost (review 007, item 6). The server ignores records it already has.
    await db.outbox.bulkPut(records.map((r) => ({ id: r.id })));
    added = fresh.length;
  });

  const present = (await db.records.bulkGet(ids)).filter(Boolean).length;
  if (present !== ids.length) return { ok: false, problem: `Only ${present} of ${ids.length} records are present after restoring` };
  return { ok: true, added, alreadyHad: ids.length - added, counts, pictures };
}
