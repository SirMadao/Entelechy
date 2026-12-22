/**
 * Focus timer notifications for a device whose app is asleep, such as a
 * locked iPhone (D-075).
 *
 * The device tells the server only when to wake it. The push carries no
 * content, so neither this server nor Apple, Google or Microsoft's push
 * service learns the activity: the service worker on the device words it.
 */
import type { Env } from "./index";

/** A push that cannot be delivered within this time is dropped: an old alert is worse than none. */
const FRESH_MS = 10 * 60_000;
/** The cron runs every minute, and each run looks this far ahead. */
const RUN_MS = 60_000;
const MAX_AHEAD_MS = 24 * 60 * 60_000;
const MAX_ALERTS = 4;

/** The browsers' own push services. The server never calls any other address a device gives it. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.notify\.windows\.com$/, /\.push\.apple\.com$/, /^updates\.push\.services\.mozilla\.com$/];

export function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2000) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && PUSH_HOSTS.some((h) => h.test(url.hostname));
  } catch {
    return false;
  }
}

const base64url = (data: ArrayBuffer | Uint8Array | string) => {
  const bytes = typeof data === "string" ? new TextEncoder().encode(data) : new Uint8Array(data);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const CURVE = { name: "ECDSA", namedCurve: "P-256" };

async function serverKey(db: D1Database): Promise<{ private_jwk: string; public_key: string }> {
  const read = () => db.prepare("SELECT private_jwk, public_key FROM push_key WHERE id = 1").first<{ private_jwk: string; public_key: string }>();
  const existing = await read();
  if (existing) return existing;
  const pair = (await crypto.subtle.generateKey(CURVE, true, ["sign", "verify"])) as CryptoKeyPair;
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const raw = (await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer;
  // Two devices asking at once must end up with the same key, so the first one saved wins.
  await db.prepare("INSERT OR IGNORE INTO push_key (id, private_jwk, public_key) VALUES (1, ?, ?)").bind(JSON.stringify(jwk), base64url(raw)).run();
  return (await read())!;
}

export const publicKey = async (db: D1Database) => (await serverKey(db)).public_key;

/** Replaces everything planned for this device. Returns false if the request makes no sense. */
export async function setAlerts(db: D1Database, deviceId: string, input: unknown, now: number): Promise<boolean> {
  const { at, endpoint } = (input ?? {}) as { at?: unknown; endpoint?: unknown };
  if (!Array.isArray(at) || at.length > MAX_ALERTS || !at.every((t) => Number.isSafeInteger(t) && t <= now + MAX_AHEAD_MS)) return false;
  if (at.length && !isPushEndpoint(endpoint)) return false;
  await db.batch([
    db.prepare("DELETE FROM push_alerts WHERE device_id = ?").bind(deviceId),
    ...[...new Set(at as number[])].map((t) => db.prepare("INSERT INTO push_alerts (device_id, at, endpoint) VALUES (?, ?, ?)").bind(deviceId, t, endpoint as string)),
  ]);
  return true;
}

/** An empty push, signed so the push service knows it comes from this server (RFC 8030, RFC 8292). */
async function push(db: D1Database, endpoint: string, origin: string, now: number, f: typeof fetch): Promise<Response> {
  const { private_jwk, public_key } = await serverKey(db);
  const key = await crypto.subtle.importKey("jwk", JSON.parse(private_jwk) as JsonWebKey, CURVE, false, ["sign"]);
  const claims = { aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 60 * 60, sub: origin };
  const unsigned = `${base64url(JSON.stringify({ typ: "JWT", alg: "ES256" }))}.${base64url(JSON.stringify(claims))}`;
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, new TextEncoder().encode(unsigned));
  return f(endpoint, {
    method: "POST",
    headers: { authorization: `vapid t=${unsigned}.${base64url(signature)}, k=${public_key}`, ttl: String(FRESH_MS / 1000), urgency: "high", "content-length": "0" },
  });
}

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Run by the cron every minute: waits for each alert due before the next run, then sends it on the second. */
export async function sendDueAlerts(
  env: Env, origin: string, clock: () => number = Date.now, f: typeof fetch = fetch, wait: (ms: number) => Promise<void> = sleep,
): Promise<void> {
  const db = env.DB;
  const started = clock();
  await db.prepare("DELETE FROM push_alerts WHERE at < ?").bind(started - FRESH_MS).run();
  const { results } = await db
    .prepare("SELECT a.device_id AS deviceId, a.at, a.endpoint FROM push_alerts a JOIN devices d ON d.id = a.device_id WHERE d.revoked_at IS NULL AND a.at < ?")
    .bind(started + RUN_MS)
    .all<{ deviceId: string; at: number; endpoint: string }>();
  await Promise.all(results.map(async ({ deviceId, at, endpoint }) => {
    try {
      if (at > clock()) await wait(at - clock());
      // Taking the row first means a pause in the meantime cancels it, and two runs never both send it.
      const taken = await db.prepare("DELETE FROM push_alerts WHERE device_id = ? AND at = ? AND endpoint = ?").bind(deviceId, at, endpoint).run();
      if (!taken.meta.changes) return;
      const res = await push(db, endpoint, origin, clock(), f);
      if (!res.ok) console.error("Push refused", res.status, new URL(endpoint).hostname);
    } catch (err) {
      console.error("Could not send an alert", err);
    }
  }));
}
