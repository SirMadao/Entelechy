/**
 * Receives health samples from Dan's iPhone Shortcut (D-084).
 *
 * The Shortcut cannot hold a paired device's cookie, so it has a key of its
 * own. That key can only add samples: it reads nothing, not even what it sent.
 * Only its hash is stored, and Dan can replace it or turn it off. No health
 * value is ever logged, returned or put in the note shown in the app.
 */
import { dayKey } from "../../shared/src/day";
import { HEALTH_DEVICE, mergeNight, readSamples, type HealthBodies } from "../../shared/src/health";
import { newId } from "../../shared/src/ids";
import { validateRecord, type EntRecord } from "../../shared/src/records";
import { newToken, sameHex, sha256Hex } from "./auth";

export const MAX_SENT = 1_000_000;
/** Today's step count changes all day, so it is saved again only this often. */
const STEPS_EVERY_MS = 2 * 3_600_000;

export async function makeHealthKey(db: D1Database, now: number): Promise<string> {
  const key = newToken();
  await db
    .prepare("INSERT INTO health_key (id, token_hash, created_at) VALUES (1, ?, ?) ON CONFLICT (id) DO UPDATE SET token_hash = excluded.token_hash, created_at = excluded.created_at, last_at = NULL, last_note = NULL")
    .bind(await sha256Hex(key), now)
    .run();
  return key;
}

export const dropHealthKey = (db: D1Database) => db.prepare("DELETE FROM health_key").run();

export async function healthStatus(db: D1Database) {
  const row = await db.prepare("SELECT created_at AS createdAt, last_at AS lastAt, last_note AS note FROM health_key WHERE id = 1").first();
  return { key: row };
}

type DayKind = "health.sleep" | "health.steps" | "health.pulse";
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Takes one request from the Shortcut: { key, data }. */
export async function receiveHealth(db: D1Database, request: Request, now: number): Promise<{ status: number; message: string }> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_SENT) return { status: 413, message: "Too much at once. Ask for fewer days." };
  const raw = await request.text();
  if (raw.length > MAX_SENT) return { status: 413, message: "Too much at once. Ask for fewer days." };
  let input = null as { key?: unknown; data?: unknown } | null;
  try { input = JSON.parse(raw) as typeof input; } catch { /* answered below */ }
  const known = await db.prepare("SELECT token_hash AS hash FROM health_key WHERE id = 1").first<{ hash: string }>();
  const key = typeof input?.key === "string" ? input.key.trim() : "";
  if (!known || !key || !sameHex(await sha256Hex(key), known.hash)) return { status: 401, message: "That key is wrong or has been replaced. Copy a new one from Entelechy." };

  const data = Array.isArray(input?.data) ? input.data.join("\n") : input?.data;
  const samples = readSamples(typeof data === "string" ? data : "", now);
  await save(db, samples, now);

  const got = [
    samples.nights.size && `${plural(samples.nights.size, "night")} of sleep`,
    samples.steps.size && `${plural(samples.steps.size, "day")} of steps`,
    samples.pulse.size && `${plural(samples.pulse.size, "day")} of heart rate`,
  ].filter(Boolean);
  const message = `${got.length ? `Got ${got.join(", ")}.` : "Nothing arrived that Entelechy could use."}${samples.unread ? ` ${plural(samples.unread, "line")} couldn’t be read.` : ""}`;
  await db.prepare("UPDATE health_key SET last_at = ?, last_note = ? WHERE id = 1").bind(now, message).run();
  return { status: 200, message };
}

async function save(db: D1Database, { nights, steps, pulse }: ReturnType<typeof readSamples>, now: number): Promise<void> {
  const days = [...nights.keys(), ...steps.keys(), ...pulse.keys()].sort();
  if (!days.length) return;
  // The latest record for each day on hand, so only a change is saved.
  const { results } = await db
    .prepare("SELECT kind, body, received_at AS at FROM records WHERE kind IN ('health.sleep', 'health.steps', 'health.pulse') AND json_extract(body, '$.on') >= ? ORDER BY seq")
    .bind(days[0]!)
    .all<{ kind: string; body: string; at: number }>();
  const had = new Map<string, { body: unknown; at: number }>();
  for (const r of results) { const body = JSON.parse(r.body) as { on: string }; had.set(`${r.kind} ${body.on}`, { body, at: r.at }); }
  const old = <K extends DayKind>(kind: K, on: string) => had.get(`${kind} ${on}`) as { body: HealthBodies[K]; at: number } | undefined;

  const records: EntRecord[] = [];
  const add = <K extends DayKind>(kind: K, body: HealthBodies[K]) => {
    if (JSON.stringify(old(kind, body.on)?.body) === JSON.stringify(body)) return;
    const id = newId(now);
    const v = validateRecord({ id, kind, ref: id, deviceId: HEALTH_DEVICE, createdAt: now, body });
    if (v.ok) records.push(v.record);
  };
  for (const [on, parts] of nights) add("health.sleep", { on, parts: mergeNight(old("health.sleep", on)?.body.parts ?? [], parts) });
  for (const [on, bpm] of pulse) add("health.pulse", { on, bpm });
  for (const [on, n] of steps) {
    const before = old("health.steps", on);
    // Steps only go up; a lower count is a day cut short.
    if (before && (n <= before.body.steps || (on === dayKey(now) && now - before.at < STEPS_EVERY_MS))) continue;
    add("health.steps", { on, steps: n });
  }
  if (!records.length) return;
  // One statement however many days arrive: the free plan limits statements per request.
  await db
    .prepare(
      `INSERT INTO records (id, kind, ref, device_id, created_at, body, received_at)
       SELECT json_extract(value, '$.id'), json_extract(value, '$.kind'), json_extract(value, '$.ref'), json_extract(value, '$.deviceId'), json_extract(value, '$.createdAt'), json_extract(value, '$.body'), ?
       FROM json_each(?)`,
    )
    .bind(now, JSON.stringify(records))
    .run();
}
