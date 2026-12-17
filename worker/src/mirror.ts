/**
 * Chronos blocks reach Google Calendar from the Worker (D-052).
 *
 * The Worker already holds every synced block record, so it is the one place
 * that copies blocks into the "Entelechy" calendar. A pass compares each
 * block with what was last sent (google_mirror) and adds, moves, renames or
 * deletes events to match. It runs after a device pushes block or activity
 * records, and when Chronos asks. So a block made offline, on another device,
 * or while Google was unreachable still arrives later, with no extra step.
 *
 * Every call is safe to repeat: events use the block's own ID, Google's 409
 * means "already there", and 404/410 on delete means "already gone".
 */
import { blockTitle, foldActivities, foldBlocks, type BlockView } from "../../shared/src/chronos";
import type { EntRecord } from "../../shared/src/records";
import { call, configured, eventIdFor, GoogleError, googleProblem, HOME_ZONE, ownCalendar, type GoogleEnv } from "./google";

/** Blocks that ended more than a day ago are not added (they still move or delete if already there). */
export const BACKFILL_MS = 86_400_000;
/** Google calls per pass, to stay well inside a Worker's subrequest limit. The rest wait for the next pass. */
export const MAX_CHANGES = 20;

export interface MirrorResult {
  /** False when Google is not set up or not connected: nothing to do. */
  connected: boolean;
  added: number;
  updated: number;
  deleted: number;
  /** Changes left for the next pass. */
  pending: number;
  /** Blocks Google refused this pass; the rest still went through (review 006, S3). Tried again next pass. */
  failed: { blockId: string; problem: string }[];
}

interface MirrorRow { block_id: string; calendar_id: string; event_id: string; sig: string }
interface RecordRow { id: string; kind: string; ref: string; device_id: string; created_at: number; body: string }

/** Does this batch of record kinds touch what Google shows? */
export const touchesCalendar = (kinds: readonly string[]) => kinds.some((k) => k.startsWith("block.") || k.startsWith("activity."));

const sigOf = (title: string, b: Pick<BlockView, "start" | "end">) => JSON.stringify([title, b.start, b.end]);

const eventBody = (title: string, b: BlockView) => ({
  summary: title,
  start: { dateTime: new Date(b.start).toISOString(), timeZone: HOME_ZONE },
  end: { dateTime: new Date(b.end).toISOString(), timeZone: HOME_ZONE },
});

async function loadRecords(db: D1Database): Promise<EntRecord[]> {
  const { results } = await db
    .prepare("SELECT id, kind, ref, device_id, created_at, body FROM records WHERE kind LIKE 'block.%' OR kind LIKE 'activity.%'")
    .all<RecordRow>();
  return results.map((r) => ({ id: r.id, kind: r.kind as EntRecord["kind"], ref: r.ref, deviceId: r.device_id, createdAt: r.created_at, body: JSON.parse(r.body) }));
}

export async function mirrorBlocks(env: GoogleEnv, now: number, f: typeof fetch = fetch): Promise<MirrorResult> {
  const result: MirrorResult = { connected: false, added: 0, updated: 0, deleted: 0, pending: 0, failed: [] };
  if (!configured(env)) return result;
  if (!(await env.DB.prepare("SELECT 1 AS ok FROM google_auth WHERE id = 1").first())) return result;
  result.connected = true;

  const records = await loadRecords(env.DB);
  const acts = foldActivities(records).all;
  const blocks = foldBlocks(records);
  const rows = new Map(
    ((await env.DB.prepare("SELECT block_id, calendar_id, event_id, sig FROM google_mirror").all<MirrorRow>()).results).map((r) => [r.block_id, r]),
  );

  // Work out what to do before calling Google, so a pass with nothing to do makes no calls.
  type Job = { kind: "add" | "update" | "delete"; block: BlockView; title: string; row?: MirrorRow };
  const jobs: Job[] = [];
  for (const b of blocks) {
    const row = rows.get(b.id);
    const title = blockTitle(b, acts);
    if (b.deleted) { if (row) jobs.push({ kind: "delete", block: b, title, row }); continue; }
    if (!row) { if (b.end > now - BACKFILL_MS) jobs.push({ kind: "add", block: b, title }); continue; }
    if (row.sig !== sigOf(title, b)) jobs.push({ kind: "update", block: b, title, row });
  }
  if (!jobs.length) return result;
  // Soonest first, so today's plan arrives before an old backlog.
  jobs.sort((a, b) => Math.abs(a.block.start - now) - Math.abs(b.block.start - now));
  const todo = jobs.slice(0, MAX_CHANGES);
  result.pending = jobs.length - todo.length;

  const calendarId = todo.some((j) => j.kind !== "delete") ? await ownCalendar(env, now, f) : null;
  const save = (b: BlockView, cal: string, title: string) =>
    env.DB.prepare(
      `INSERT INTO google_mirror (block_id, calendar_id, event_id, sig, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (block_id) DO UPDATE SET calendar_id = excluded.calendar_id, event_id = excluded.event_id, sig = excluded.sig, updated_at = excluded.updated_at`,
    ).bind(b.id, cal, eventIdFor(b.id), sigOf(title, b), now).run();
  const eventPath = (cal: string, id: string) => `/calendars/${encodeURIComponent(cal)}/events/${encodeURIComponent(id)}`;
  const json = (method: string, body: unknown): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

  // One block Google keeps refusing must not hold back the others (review 006, S3).
  for (const job of todo) {
    try {
      await runJob(job);
    } catch (err) {
      if (!(err instanceof GoogleError)) throw err;
      // Not connected or the sign-in expired: every other job would fail the same way.
      if (err.status === 409) throw err;
      result.failed.push({ blockId: job.block.id, problem: err.message });
    }
  }
  return result;

  async function runJob(job: Job): Promise<void> {
    const b = job.block;
    const id = eventIdFor(b.id);
    if (job.kind === "delete") {
      const res = await call(env, now, f, eventPath(job.row!.calendar_id, job.row!.event_id), { method: "DELETE" });
      if (!res.ok && res.status !== 404 && res.status !== 410) throw await googleProblem(res);
      await env.DB.prepare("DELETE FROM google_mirror WHERE block_id = ?").bind(b.id).run();
      result.deleted++;
      return;
    }
    const cal = calendarId!;
    if (job.kind === "update" && job.row!.calendar_id === cal) {
      // Moved or renamed. If Dan deleted the event in Google, it stays deleted (a PATCH does not bring it back).
      const res = await call(env, now, f, eventPath(cal, job.row!.event_id), json("PATCH", eventBody(job.title, b)));
      if (!res.ok && res.status !== 404 && res.status !== 410) throw await googleProblem(res);
      await save(b, cal, job.title);
      result.updated++;
      return;
    }
    // A row on another calendar means the Entelechy calendar changed (another Google account): add it afresh.
    const res = await call(env, now, f, `/calendars/${encodeURIComponent(cal)}/events`, json("POST", {
      id, ...eventBody(job.title, b), description: `Planned in Entelechy (ref ${b.id})`,
    }));
    if (res.status === 409) {
      // Already there: added earlier by the app, or deleted in Google and kept as cancelled. Make it match and show it.
      const fix = await call(env, now, f, eventPath(cal, id), json("PATCH", { ...eventBody(job.title, b), status: "confirmed" }));
      if (!fix.ok) throw await googleProblem(fix);
    } else if (!res.ok) throw await googleProblem(res);
    await save(b, cal, job.title);
    result.added++;
  }
}

/** For waitUntil after a push: a failure is retried by the next pass, so it is only logged. */
export async function mirrorQuietly(env: GoogleEnv, now: number, f: typeof fetch = fetch): Promise<void> {
  try {
    const r = await mirrorBlocks(env, now, f);
    for (const x of r.failed) console.error("Google refused block", x.blockId, x.problem);
  } catch (err) {
    console.error("Google mirror pass failed:", err instanceof GoogleError ? err.message : err);
  }
}
