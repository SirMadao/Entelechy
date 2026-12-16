/**
 * The one Entelechy server (D-048): serves the app's files and, under /api/,
 * device pairing and sync. The Google connection is added in a later PR.
 */
import { listDevices, pair, recognise, revokeDevice } from "./auth";
import { pull, push } from "./sync";

export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  /** Worker secret set by Dan: typed once on each device to pair it. */
  PAIRING_PASSPHRASE?: string;
}

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { "cache-control": "no-store", ...headers } });

/** Refuses state-changing requests from other sites (in addition to SameSite=Strict cookies). */
function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  return origin === new URL(request.url).origin;
}

async function body(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function handleApi(request: Request, env: Env, now = Date.now()): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (path === "/api/health") return json({ ok: true });
  if (method !== "GET" && !sameOrigin(request)) return json({ error: "cross-site request refused" }, 403);

  if (path === "/api/pair" && method === "POST") {
    const result = await pair(env.DB, env.PAIRING_PASSPHRASE, ((await body(request)) ?? {}) as object, now);
    if (!result.ok) return json({ error: result.error }, result.status);
    return json({ device: result.device }, 200, { "set-cookie": result.cookie });
  }

  const device = await recognise(env.DB, request, now);
  if (!device) return json({ error: "this device is not paired" }, 401);

  if (path === "/api/me" && method === "GET") return json({ device });
  if (path === "/api/sync/push" && method === "POST") return json(await push(env.DB, device, await body(request), now));
  if (path === "/api/sync/pull" && method === "GET") {
    return json(await pull(env.DB, Number(url.searchParams.get("after") ?? 0), Number(url.searchParams.get("limit") ?? 500)));
  }
  if (path === "/api/devices" && method === "GET") return json({ devices: await listDevices(env.DB) });
  const revoke = path.match(/^\/api\/devices\/([0-9a-f-]{36})\/revoke$/);
  if (revoke && method === "POST") return json({ revoked: await revokeDevice(env.DB, revoke[1]!, now) });

  return json({ error: "not found" }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env);
      } catch (err) {
        console.error(err);
        return json({ error: "server error" }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
