/**
 * Device pairing and recognition (R3a, R4/R7).
 *
 * There are no accounts or passwords to leak. Dan sets one pairing
 * passphrase as a Worker secret. A device that sends it once is given its
 * own long-lived token in an HttpOnly, Secure, SameSite=Strict cookie, which
 * scripts cannot read and Safari's 7-day limit on script-written storage does
 * not touch. Only a hash of each token is stored. Dan can revoke a device.
 */
import { isId } from "../../shared/src/ids";

export const COOKIE = "ent_device";
const COOKIE_MAX_AGE = 400 * 24 * 60 * 60; // the longest browsers allow
const MAX_FAILURES_PER_HOUR = 10;

export interface Device {
  id: string;
  name: string;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time comparison of two equal-length hex strings. */
export function sameHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

export function deviceCookie(token: string): string {
  return `${COOKIE}=${token}; Path=/api/; Max-Age=${COOKIE_MAX_AGE}; HttpOnly; Secure; SameSite=Strict`;
}

/** The paired device making this request, or null. Updates its last-seen time. */
export async function recognise(db: D1Database, request: Request, now: number): Promise<Device | null> {
  const token = readCookie(request, COOKIE);
  if (!token) return null;
  const row = await db
    .prepare("SELECT id, name FROM devices WHERE token_hash = ? AND revoked_at IS NULL")
    .bind(await sha256Hex(token))
    .first<Device>();
  if (!row) return null;
  await db.prepare("UPDATE devices SET last_seen_at = ? WHERE id = ?").bind(now, row.id).run();
  return row;
}

export type PairResult =
  | { ok: true; device: Device; cookie: string }
  | { ok: false; status: number; error: string };

/** Pairs a device that knows the passphrase. Failed attempts are limited per hour. */
export async function pair(
  db: D1Database,
  passphrase: string | undefined,
  input: { deviceId?: unknown; name?: unknown; passphrase?: unknown },
  now: number,
): Promise<PairResult> {
  if (!passphrase) return { ok: false, status: 503, error: "pairing is not set up" };
  const hourAgo = now - 60 * 60_000;
  const failures = await db.prepare("SELECT COUNT(*) AS n FROM pair_failures WHERE at > ?").bind(hourAgo).first<{ n: number }>();
  if ((failures?.n ?? 0) >= MAX_FAILURES_PER_HOUR) return { ok: false, status: 429, error: "too many attempts; try again later" };

  const given = typeof input.passphrase === "string" ? input.passphrase : "";
  if (!sameHex(await sha256Hex(given), await sha256Hex(passphrase))) {
    await db.batch([
      db.prepare("INSERT INTO pair_failures (at) VALUES (?)").bind(now),
      db.prepare("DELETE FROM pair_failures WHERE at <= ?").bind(hourAgo),
    ]);
    return { ok: false, status: 401, error: "wrong passphrase" };
  }
  if (!isId(input.deviceId)) return { ok: false, status: 400, error: "bad deviceId" };
  const name = typeof input.name === "string" ? input.name.trim().slice(0, 60) : "";
  if (!name) return { ok: false, status: 400, error: "name the device" };

  const token = newToken();
  // Re-pairing a device replaces its token (and un-revokes it).
  await db
    .prepare(
      `INSERT INTO devices (id, name, token_hash, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, token_hash = excluded.token_hash, last_seen_at = excluded.last_seen_at, revoked_at = NULL`,
    )
    .bind(input.deviceId, name, await sha256Hex(token), now, now)
    .run();
  return { ok: true, device: { id: input.deviceId, name }, cookie: deviceCookie(token) };
}

export async function listDevices(db: D1Database) {
  const { results } = await db
    .prepare("SELECT id, name, created_at AS createdAt, last_seen_at AS lastSeenAt, revoked_at AS revokedAt FROM devices ORDER BY created_at")
    .all();
  return results;
}

export async function revokeDevice(db: D1Database, id: string, now: number): Promise<boolean> {
  const r = await db.prepare("UPDATE devices SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").bind(now, id).run();
  return (r.meta.changes ?? 0) > 0;
}
