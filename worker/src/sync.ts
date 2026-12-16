/**
 * Sync (R4/R7, D-048): devices push records they made and pull everything
 * after the last position they saw. Records are immutable, so pushing the
 * same record twice is harmless and the server never merges anything.
 */
import { validateRecord, type EntRecord } from "../../shared/src/records";
import type { Device } from "./auth";

export const MAX_PUSH = 500;
export const MAX_PULL = 500;

export interface PushResult {
  accepted: string[];
  rejected: { id: unknown; problem: string }[];
}

export async function push(db: D1Database, device: Device, input: unknown, now: number): Promise<PushResult> {
  const list = (input as { records?: unknown })?.records;
  if (!Array.isArray(list)) return { accepted: [], rejected: [{ id: null, problem: "expected { records: [...] }" }] };
  if (list.length > MAX_PUSH) return { accepted: [], rejected: [{ id: null, problem: `at most ${MAX_PUSH} records per push` }] };

  const accepted: string[] = [];
  const rejected: PushResult["rejected"] = [];
  const statements: D1PreparedStatement[] = [];
  for (const raw of list) {
    const v = validateRecord(raw);
    if (!v.ok) {
      rejected.push({ id: (raw as { id?: unknown })?.id ?? null, problem: v.problem });
      continue;
    }
    // A device may only send records it made itself.
    if (v.record.deviceId !== device.id) {
      rejected.push({ id: v.record.id, problem: "record belongs to another device" });
      continue;
    }
    const r = v.record;
    statements.push(
      db
        .prepare(
          "INSERT INTO records (id, kind, ref, device_id, created_at, body, received_at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING",
        )
        .bind(r.id, r.kind, r.ref, r.deviceId, r.createdAt, JSON.stringify(r.body), now),
    );
    accepted.push(r.id);
  }
  if (statements.length) await db.batch(statements);
  return { accepted, rejected };
}

interface Row {
  seq: number;
  id: string;
  kind: string;
  ref: string;
  device_id: string;
  created_at: number;
  body: string;
}

export interface PullResult {
  records: (EntRecord & { seq: number })[];
  /** Pass this as `after` next time. */
  last: number;
  more: boolean;
}

export async function pull(db: D1Database, after: number, limit = MAX_PULL): Promise<PullResult> {
  const n = Math.min(Math.max(1, Math.floor(limit)), MAX_PULL);
  const { results } = await db
    .prepare("SELECT seq, id, kind, ref, device_id, created_at, body FROM records WHERE seq > ? ORDER BY seq LIMIT ?")
    .bind(Math.max(0, Math.floor(after) || 0), n + 1)
    .all<Row>();
  const page = results.slice(0, n);
  return {
    records: page.map((r) => ({
      seq: r.seq,
      id: r.id,
      kind: r.kind as EntRecord["kind"],
      ref: r.ref,
      deviceId: r.device_id,
      createdAt: r.created_at,
      body: JSON.parse(r.body),
    })),
    last: page.length ? page[page.length - 1]!.seq : after,
    more: results.length > n,
  };
}
