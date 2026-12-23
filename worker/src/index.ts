/**
 * The one Entelechy server (D-048): serves the app's files and, under /api/,
 * device pairing, sync and the Google Calendar connection (D-052).
 */
import { publicKey, sendDueAlerts, setAlerts } from "./alerts";
import { listDevices, pair, recognise, revokeDevice } from "./auth";
import { addEvent, beginConnect, configured, deleteBlockEvent, deleteEvent, disconnect, finishConnect, GoogleError, listEvents, status, updateEvent } from "./google";
import { dropHealthKey, healthStatus, makeHealthKey, receiveHealth } from "./health";
import { mirrorBlocks, mirrorQuietly, touchesCalendar } from "./mirror";
import { command, commandStream, mapping, NexusError, nexusStatus, schedule, summary, talkFeedback } from "./nexus";
import { readPicture, savePicture } from "./pictures";
import { linkSheet, sheetStatus, sheetTable, syncSheet, syncSheetQuietly, touchesSheet, unlinkSheet } from "./sheet";
import { pull, push } from "./sync";
import { transcribe } from "./speaking";
import { speakLine, voiceStatus } from "./voice";
import { addDays, londonInstant } from "../../shared/src/chronos";
import { dayKey } from "../../shared/src/day";
import { isPictureId } from "../../shared/src/pictures";
import { CALENDAR_DAYS } from "../../shared/src/nexus/context";

export interface Env {
  ASSETS: Fetcher;
  DB: D1Database;
  /** This app's address, which push services ask senders to give (wrangler.jsonc). */
  APP_ORIGIN: string;
  /** Worker secret set by Dan: typed once on each device to pair it. */
  PAIRING_PASSPHRASE?: string;
  /** Worker secrets set by Dan for the Google connection (D-052). */
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  /** Worker secret set by Dan for Nexus's language layer (D-022, D-057). */
  ANTHROPIC_API_KEY?: string;
  /** Worker secret set by Dan for Nexus's paid voice (D-091) and for turning recorded talks into text (D-092). */
  ELEVENLABS_API_KEY?: string;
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

/** Runs work after the response is sent (the Worker's waitUntil). */
export type Later = (work: Promise<unknown>) => void;

export async function handleApi(request: Request, env: Env, now = Date.now(), f: typeof fetch = fetch, later: Later = () => undefined): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (path === "/api/health") return json({ ok: true });
  // Google sends the browser back here after sign-in. It is a cross-site
  // navigation, so the device cookie (SameSite=Strict) is not sent: the
  // one-time state made for a paired device is what is checked instead.
  if (path === "/api/google/callback" && method === "GET") {
    if (!configured(env)) return Response.redirect(`${url.origin}/#/chronos?google=not-set-up`, 302);
    return Response.redirect(await finishConnect(env, url, now, f), 302);
  }
  // The iPhone Shortcut has no cookie and sends no origin: it is checked by its own key, which can only add samples (D-084).
  if (path === "/api/iphone" && method === "POST") {
    const { status, message } = await receiveHealth(env.DB, request, now);
    return json({ message }, status);
  }
  if (method !== "GET" && !sameOrigin(request)) return json({ error: "cross-site request refused" }, 403);

  if (path === "/api/pair" && method === "POST") {
    const result = await pair(env.DB, env.PAIRING_PASSPHRASE, ((await body(request)) ?? {}) as object, now);
    if (!result.ok) return json({ error: result.error }, result.status);
    return json({ device: result.device }, 200, { "set-cookie": result.cookie });
  }

  const device = await recognise(env.DB, request, now);
  if (!device) return json({ error: "this device is not paired" }, 401);

  if (path === "/api/me" && method === "GET") return json({ device });
  if (path === "/api/sync/push" && method === "POST") {
    const input = await body(request);
    const result = await push(env.DB, device, input, now);
    // New or changed blocks go to Google Calendar without anyone waiting for it (D-052).
    const list = (input as { records?: unknown })?.records;
    const kinds = Array.isArray(list) ? list.map((r) => String((r as { kind?: unknown })?.kind ?? "")) : [];
    if (result.accepted.length && touchesCalendar(kinds)) later(mirrorQuietly(env, now, f));
    if (result.accepted.length && touchesSheet(kinds)) later(syncSheetQuietly(env, now, f, true)); // D-064
    return json(result);
  }
  if (path === "/api/sync/pull" && method === "GET") {
    // An open device pulls every minute, which is when the revision Sheet is checked for changes (D-064).
    later(syncSheetQuietly(env, now, f));
    return json(await pull(env.DB, Number(url.searchParams.get("after") ?? 0), Number(url.searchParams.get("limit") ?? 500)));
  }
  const picture = path.match(/^\/api\/pictures\/([0-9a-f-]{36})$/)?.[1]; // D-088
  if (picture && isPictureId(picture)) {
    if (method === "PUT") { const { status, error } = await savePicture(env.DB, picture, request, now); return json(error ? { error } : { ok: true }, status); }
    if (method === "GET") { const data = await readPicture(env.DB, picture); return data ? json({ data }) : json({ error: "no such picture" }, 404); }
  }
  if (path === "/api/alerts/key" && method === "GET") return json({ key: await publicKey(env.DB) });
  if (path === "/api/alerts" && method === "PUT") {
    const ok = await setAlerts(env.DB, device.id, await body(request), now);
    return ok ? json({ ok }) : json({ error: "bad alerts" }, 400);
  }
  if (path === "/api/iphone/key" && method === "GET") return json(await healthStatus(env.DB));
  if (path === "/api/iphone/key" && method === "POST") return json({ key: await makeHealthKey(env.DB, now) });
  if (path === "/api/iphone/key" && method === "DELETE") { await dropHealthKey(env.DB); return json({ ok: true }); }
  if (path === "/api/devices" && method === "GET") return json({ devices: await listDevices(env.DB) });
  const revoke = path.match(/^\/api\/devices\/([0-9a-f-]{36})\/revoke$/);
  if (revoke && method === "POST") return json({ revoked: await revokeDevice(env.DB, revoke[1]!, now) });

  if (path.startsWith("/api/google/")) {
    try {
      return await google(path, method, request, url, env, device.id, now, f);
    } catch (err) {
      if (err instanceof GoogleError) return json({ error: err.message }, err.status);
      throw err;
    } finally {
      if (method !== "GET") ahead = null;
    }
  }

  if (path.startsWith("/api/nexus/") || path.startsWith("/api/speaking/")) {
    try {
      if (path === "/api/nexus/status" && method === "GET") return json(await nexusStatus(env, now));
      if (path === "/api/nexus/voice" && method === "GET") return json(await voiceStatus(env, now, f));
      if (path === "/api/nexus/voice" && method === "POST") {
        const audio = await speakLine(env, await body(request), now, f, later);
        return new Response(audio, { headers: { "content-type": "audio/mpeg", "cache-control": "no-store" } });
      }
      if (path === "/api/nexus/command" && method === "POST") {
        const input = await body(request);
        const calendar = () => calendarAhead(env, now, f);
        if ((input as { stream?: unknown } | null)?.stream === true) return commandStream(env, input, now, f, calendar, later);
        return json(await command(env, input, now, f, calendar));
      }
      if (path === "/api/nexus/calendar" && method === "GET") {
        const events = await calendarAhead(env, now, f);
        return json({ events: events && events.map(({ title, start, end, allDay, blockId }) => ({ title, start, end, allDay, blockId })) });
      }
      if (path === "/api/nexus/summary" && method === "POST") return json(await summary(env, await body(request), now, f));
      if (path === "/api/nexus/mapping" && method === "POST") return json(await mapping(env, await body(request), now, f));
      if (path === "/api/speaking/transcript" && method === "POST") return json(await transcribe(env, request, now, f, later));
      if (path === "/api/speaking/feedback" && method === "POST") return json(await talkFeedback(env, await body(request), now, f));
      if (path === "/api/nexus/schedule" && method === "POST") return json(await schedule(env, await body(request), now, f));
    } catch (err) {
      if (err instanceof NexusError) return json({ error: err.message, ...err.extra }, err.status);
      if (err instanceof GoogleError) return json({ error: err.message }, err.status);
      throw err;
    }
  }

  return json({ error: "not found" }, 404);
}

/** Dan's Google events from the start of today (London) for CALENDAR_DAYS days, or null when Google is not connected (D-062). */
async function calendarAhead(env: Env, now: number, f: typeof fetch) {
  const today = dayKey(now);
  if (ahead && ahead.db === env.DB && ahead.today === today && now - ahead.at < AHEAD_MS) return ahead.events;
  if (!(await status(env)).connected) return null;
  const events = await listEvents(env, londonInstant(today, 0), londonInstant(addDays(today, CALENDAR_DAYS), 0), now, f);
  ahead = { db: env.DB, today, at: now, events };
  return events;
}

/**
 * The last read, kept for a minute in this Worker's memory only. The app asks
 * for the calendar when Nexus opens, so it is ready by the time Dan has
 * finished speaking. Any change made through Entelechy forgets it.
 */
const AHEAD_MS = 60_000;
let ahead: { db: D1Database; today: string; at: number; events: Awaited<ReturnType<typeof listEvents>> } | null = null;

async function google(path: string, method: string, request: Request, url: URL, env: Env, deviceId: string, now: number, f: typeof fetch): Promise<Response> {
  if (path === "/api/google/status" && method === "GET") return json(await status(env));
  if (!configured(env)) return json({ error: "Google is not set up on the server" }, 503);
  if (path === "/api/google/connect" && method === "POST") {
    const back = ((await body(request)) as { back?: unknown } | null)?.back === "academy" ? "academy" : "chronos";
    return json({ url: await beginConnect(env, url.origin, deviceId, now, back) });
  }
  if (path === "/api/google/sheet" && method === "GET") return json(await sheetStatus(env));
  if (path === "/api/google/sheet/link" && method === "POST") return json(await linkSheet(env, await body(request), now, f));
  if (path === "/api/google/sheet/sync" && method === "POST") return json(await syncSheet(env, now, f, true));
  if (path === "/api/google/sheet/table" && method === "GET") return json(await sheetTable(env, now, f));
  if (path === "/api/google/sheet/edit" && method === "POST") return json(await sheetTable(env, now, f, await body(request)));
  if (path === "/api/google/sheet/unlink" && method === "POST") { await unlinkSheet(env); return json({ ok: true }); }
  if (path === "/api/google/disconnect" && method === "POST") { await disconnect(env, f); return json({ ok: true }); }
  if (path === "/api/google/events" && method === "GET") {
    const from = Number(url.searchParams.get("from"));
    const to = Number(url.searchParams.get("to"));
    if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from || to - from > 45 * 86_400_000) return json({ error: "bad range" }, 400);
    return json({ events: await listEvents(env, from, to, now, f) });
  }
  if (path === "/api/google/events" && method === "POST") return json(await addEvent(env, await body(request), now, f));
  if (path === "/api/google/mirror" && method === "POST") return json(await mirrorBlocks(env, now, f));
  if (path === "/api/google/events/update" && method === "POST") { await updateEvent(env, await body(request), now, f); return json({ ok: true }); }
  if (path === "/api/google/events/delete" && method === "POST") {
    const b = ((await body(request)) ?? {}) as { calendarId?: unknown; eventId?: unknown; blockId?: unknown };
    if (typeof b.blockId === "string") await deleteBlockEvent(env, b.blockId, now, f);
    else await deleteEvent(env, String(b.calendarId ?? ""), String(b.eventId ?? ""), now, f);
    return json({ ok: true });
  }
  return json({ error: "not found" }, 404);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env, Date.now(), fetch, (work) => ctx.waitUntil(work));
      } catch (err) {
        console.error(err);
        return json({ error: "server error" }, 500);
      }
    }
    return env.ASSETS.fetch(request);
  },
  /** Every minute: focus timer notifications (D-075). */
  async scheduled(_event: ScheduledController, env: Env): Promise<void> {
    await sendDueAlerts(env, env.APP_ORIGIN);
  },
} satisfies ExportedHandler<Env>;
