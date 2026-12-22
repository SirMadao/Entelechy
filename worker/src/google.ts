/**
 * Direct Google Calendar connection (D-052, R3a).
 *
 * Dan signs in once from a paired device. Google sends a refresh token, which
 * is stored encrypted in D1 and used to get short-lived access tokens. The
 * client ID and secret are Worker secrets that Dan sets; nothing about them
 * is in the repository. Dan chose full calendar access (D-052), so Chronos can
 * list, add and delete events; it adds new ones to its own "Entelechy"
 * calendar (D-038).
 */
export const SCOPE = "https://www.googleapis.com/auth/calendar";
/** For the revision Sheet (D-064). Dan can untick it; Chronos still works without it. */
export const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const REVOKE_URL = "https://oauth2.googleapis.com/revoke";
const API = "https://www.googleapis.com/calendar/v3";
const STATE_TTL = 10 * 60_000;
export const HOME_ZONE = "Europe/London";

export interface GoogleEnv {
  DB: D1Database;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
}
type Fetch = typeof fetch;

export const configured = (env: GoogleEnv) => !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
export const redirectUri = (origin: string) => `${origin}/api/google/callback`;

/* ---------- token encryption ---------- */

const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function key(secret: string): Promise<CryptoKey> {
  const raw = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`entelechy google token key|${secret}`));
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
export async function seal(secret: string, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await key(secret), new TextEncoder().encode(text)));
  return `${b64(iv)}.${b64(data)}`;
}
export async function unseal(secret: string, sealed: string): Promise<string> {
  const [iv, data] = sealed.split(".") as [string, string];
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv) }, await key(secret), unb64(data));
  return new TextDecoder().decode(plain);
}

/* ---------- connecting ---------- */

/** A Google sign-in address for a paired device, with a one-time state. */
export async function beginConnect(env: GoogleEnv, origin: string, deviceId: string, now: number, back: "chronos" | "academy" = "chronos"): Promise<string> {
  const state = b64(crypto.getRandomValues(new Uint8Array(24))).replace(/[+/=]/g, "");
  await env.DB.batch([
    env.DB.prepare("DELETE FROM google_states WHERE created_at < ?").bind(now - STATE_TTL),
    env.DB.prepare("INSERT INTO google_states (state, device_id, created_at, back) VALUES (?, ?, ?, ?)").bind(state, deviceId, now, back),
  ]);
  const q = new URLSearchParams({
    client_id: env.GOOGLE_CLIENT_ID!,
    redirect_uri: redirectUri(origin),
    response_type: "code",
    scope: `${SCOPE} ${SHEETS_SCOPE}`,
    access_type: "offline",
    prompt: "consent", // always return a refresh token
    include_granted_scopes: "true",
    state,
  });
  return `${AUTH_URL}?${q}`;
}

/** Google's reply after sign-in. Returns where to send the browser. */
export async function finishConnect(env: GoogleEnv, url: URL, now: number, f: Fetch = fetch): Promise<string> {
  const state = url.searchParams.get("state") ?? "";
  const row = await env.DB.prepare("SELECT created_at, back FROM google_states WHERE state = ?").bind(state).first<{ created_at: number; back: string | null }>();
  const done = (result: string) => `${url.origin}/#/${row?.back === "academy" ? "academy" : "chronos"}?google=${result}`;
  await env.DB.prepare("DELETE FROM google_states WHERE state = ?").bind(state).run();
  if (!row || now - row.created_at > STATE_TTL) return done("expired");
  const code = url.searchParams.get("code");
  if (!code) return done("cancelled");
  const res = await f(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code, client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, redirect_uri: redirectUri(url.origin), grant_type: "authorization_code",
    }),
  });
  if (!res.ok) return done("failed");
  const tokens = (await res.json()) as { refresh_token?: string; access_token?: string; expires_in?: number; scope?: string };
  if (!tokens.refresh_token || !tokens.access_token) return done("failed");
  const scopes = (tokens.scope ?? "").split(" ");
  if (!scopes.includes(SCOPE)) return done("no-calendar");
  cache = { token: tokens.access_token, until: now + ((tokens.expires_in ?? 3600) - 120) * 1000 };
  const primary = await f(`${API}/calendars/primary`, { headers: { authorization: `Bearer ${tokens.access_token}` } });
  const account = primary.ok ? ((await primary.json()) as { id?: string }).id ?? null : null;
  await env.DB.prepare(
    `INSERT INTO google_auth (id, refresh_enc, account, calendar_id, connected_at, scopes) VALUES (1, ?, ?, NULL, ?, ?)
     ON CONFLICT (id) DO UPDATE SET scopes = excluded.scopes, refresh_enc = excluded.refresh_enc, account = excluded.account, connected_at = excluded.connected_at`,
  ).bind(await seal(env.GOOGLE_CLIENT_SECRET!, tokens.refresh_token), account, now, scopes.join(" ")).run();
  return done(row.back === "academy" && !scopes.includes(SHEETS_SCOPE) ? "no-sheets" : "connected");
}

export async function status(env: GoogleEnv) {
  if (!configured(env)) return { configured: false, connected: false, account: null };
  const row = await env.DB.prepare("SELECT account FROM google_auth WHERE id = 1").first<{ account: string | null }>();
  return { configured: true, connected: !!row, account: row?.account ?? null };
}

export async function disconnect(env: GoogleEnv, f: Fetch = fetch): Promise<void> {
  const row = await env.DB.prepare("SELECT refresh_enc FROM google_auth WHERE id = 1").first<{ refresh_enc: string }>();
  if (row && configured(env)) {
    try {
      const token = await unseal(env.GOOGLE_CLIENT_SECRET!, row.refresh_enc);
      await f(`${REVOKE_URL}?${new URLSearchParams({ token })}`, { method: "POST" });
    } catch { /* forgetting it here is what matters */ }
  }
  await env.DB.prepare("DELETE FROM google_auth WHERE id = 1").run();
  cache = null;
}

/* ---------- calling the Calendar API ---------- */

let cache: { token: string; until: number } | null = null;
export const forgetAccessToken = () => { cache = null; };

export class GoogleError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** The stored refresh token. It can't be read if the client secret changed since sign-in (the key comes from it). */
async function readRefreshToken(env: GoogleEnv, sealed: string): Promise<string> {
  try {
    return await unseal(env.GOOGLE_CLIENT_SECRET!, sealed);
  } catch {
    throw new GoogleError(409, "The Google sign-in can't be read since the client secret changed. Connect Google again.");
  }
}

async function accessToken(env: GoogleEnv, now: number, f: Fetch): Promise<string> {
  if (cache && cache.until > now) return cache.token;
  const row = await env.DB.prepare("SELECT refresh_enc FROM google_auth WHERE id = 1").first<{ refresh_enc: string }>();
  if (!row) throw new GoogleError(409, "Google is not connected");
  const res = await f(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID!, client_secret: env.GOOGLE_CLIENT_SECRET!, grant_type: "refresh_token",
      refresh_token: await readRefreshToken(env, row.refresh_enc),
    }),
  });
  if (!res.ok) {
    const error = ((await res.json().catch(() => ({}))) as { error?: string }).error;
    // invalid_grant: the sign-in expired or was revoked. Only then is the stored sign-in forgotten (review 006, S4).
    if (error === "invalid_grant") {
      await env.DB.prepare("DELETE FROM google_auth WHERE id = 1").run();
      throw new GoogleError(409, "Google sign-in expired; connect again");
    }
    // invalid_client and the like: a setup problem. Keep the sign-in so fixing the secret is enough.
    if (error === "invalid_client" || error === "unauthorized_client")
      throw new GoogleError(502, "Google refused the app's client ID or secret. Check GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET on the Worker.");
    throw new GoogleError(502, "Google did not answer");
  }
  const t = (await res.json()) as { access_token: string; expires_in?: number };
  cache = { token: t.access_token, until: now + ((t.expires_in ?? 3600) - 120) * 1000 };
  return t.access_token;
}

/** Calls Google with the stored sign-in. `path` is a Calendar path, or a full address for another Google API. */
export async function call(env: GoogleEnv, now: number, f: Fetch, path: string, init: RequestInit = {}): Promise<Response> {
  const go = async () => f(path.startsWith("https://") ? path : `${API}${path}`, { ...init, headers: { ...(init.headers ?? {}), authorization: `Bearer ${await accessToken(env, now, f)}` } });
  let res = await go();
  if (res.status === 401) { cache = null; res = await go(); }
  return res;
}

export interface CalEvent {
  calendarId: string;
  id: string;
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  /** The Chronos block this event was added for, if any. */
  blockId: string | null;
  /** Other people invited, when Dan organised it: deleting it cancels it for them too (review 006, S5). */
  guests: number;
}

/** A block's event ID: its UUID without dashes (Google allows 0-9 and a-v). */
export const eventIdFor = (blockId: string) => blockId.replace(/-/g, "").toLowerCase();
const blockIdFrom = (eventId: string) =>
  /^[0-9a-f]{32}$/.test(eventId) ? `${eventId.slice(0, 8)}-${eventId.slice(8, 12)}-${eventId.slice(12, 16)}-${eventId.slice(16, 20)}-${eventId.slice(20)}` : null;

interface GEvent {
  id: string; summary?: string; status?: string; start?: { dateTime?: string; date?: string }; end?: { dateTime?: string; date?: string };
  organizer?: { self?: boolean }; attendees?: { self?: boolean; resource?: boolean }[];
}

/** Turns a failed Google answer into a message Dan can act on. */
export async function googleProblem(res: Response, api: "Calendar" | "Sheets" = "Calendar"): Promise<GoogleError> {
  const data = (await res.json().catch(() => ({}))) as { error?: { message?: string; errors?: { reason?: string }[]; details?: { reason?: string }[] } };
  const reasons = [...(data.error?.errors ?? []), ...(data.error?.details ?? [])].map((e) => e.reason ?? "");
  const message = data.error?.message ?? "";
  if (reasons.some((r) => /accessNotConfigured|SERVICE_DISABLED/i.test(r)) || /has not been used|is disabled/i.test(message))
    return new GoogleError(502, `The Google ${api} API is turned off in your Google Cloud project. Turn it on (APIs & Services → Library → Google ${api} API → Enable), wait a minute, then reload.`);
  if (res.status === 403 && /insufficient/i.test(message + reasons.join(" ")))
    return new GoogleError(409, `Google did not give Entelechy ${api === "Sheets" ? "access to Sheets. Sign in again and tick the Google Sheets box" : "calendar access. Disconnect, connect again and tick the calendar box"}.`);
  return new GoogleError(502, `Google ${api} refused (${res.status})${message ? `: ${message}` : ""}`);
}

interface ListedCalendar { id: string; selected?: boolean; hidden?: boolean; deleted?: boolean; primary?: boolean }

/** The calendars Dan sees in Google Calendar (ticked in its sidebar), plus Chronos's own. */
async function calendarsToRead(env: GoogleEnv, now: number, f: Fetch, own: string | null): Promise<string[]> {
  const ids: string[] = [];
  let page: string | undefined;
  do {
    const q = new URLSearchParams({ minAccessRole: "reader", maxResults: "250", ...(page ? { pageToken: page } : {}) });
    const res = await call(env, now, f, `/users/me/calendarList?${q}`);
    if (!res.ok) throw await googleProblem(res);
    const data = (await res.json()) as { items?: ListedCalendar[]; nextPageToken?: string };
    for (const c of data.items ?? []) {
      if (c.deleted || c.hidden) continue;
      if (c.primary) ids.unshift("primary");
      else if (c.selected || c.id === own) ids.push(c.id);
    }
    page = data.nextPageToken;
  } while (page);
  if (!ids.includes("primary")) ids.unshift("primary");
  if (own && !ids.includes(own)) ids.push(own);
  return ids;
}

/** Events between two instants on every calendar Dan shows in Google Calendar. */
export async function listEvents(env: GoogleEnv, from: number, to: number, now: number, f: Fetch = fetch): Promise<CalEvent[]> {
  const own = (await env.DB.prepare("SELECT calendar_id FROM google_auth WHERE id = 1").first<{ calendar_id: string | null }>())?.calendar_id ?? null;
  const calendars = await calendarsToRead(env, now, f, own);
  const out: CalEvent[] = [];
  const seen = new Set<string>();
  await Promise.all(calendars.map(async (cal) => {
    const q = new URLSearchParams({ timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), singleEvents: "true", orderBy: "startTime", maxResults: "250" });
    const res = await call(env, now, f, `/calendars/${encodeURIComponent(cal)}/events?${q}`);
    // A calendar that was deleted, or a shared one we may no longer read, is skipped; the main one must work.
    if (!res.ok) { if (cal !== "primary" && (res.status === 404 || res.status === 403)) return; throw await googleProblem(res); }
    const items = ((await res.json()) as { items?: GEvent[] }).items ?? [];
    for (const e of items) {
      if (e.status === "cancelled" || !e.start || !e.end) continue;
      const allDay = !e.start.dateTime;
      const start = Date.parse(e.start.dateTime ?? `${e.start.date}T00:00:00Z`);
      const end = Date.parse(e.end.dateTime ?? `${e.end.date}T00:00:00Z`);
      // The same meeting can sit on two calendars; show it once.
      const dup = `${e.summary ?? ""}|${start}|${end}`;
      if (seen.has(dup)) continue;
      seen.add(dup);
      const guests = e.organizer?.self ? (e.attendees ?? []).filter((a) => !a.self && !a.resource).length : 0;
      out.push({ calendarId: cal, id: e.id, title: e.summary ?? "(no title)", start, end, allDay, blockId: cal === own ? blockIdFrom(e.id) : null, guests });
    }
  }));
  return out.sort((a, b) => a.start - b.start || a.title.localeCompare(b.title));
}

export async function ownCalendar(env: GoogleEnv, now: number, f: Fetch): Promise<string> {
  const row = await env.DB.prepare("SELECT calendar_id FROM google_auth WHERE id = 1").first<{ calendar_id: string | null }>();
  if (row?.calendar_id) {
    const check = await call(env, now, f, `/calendars/${encodeURIComponent(row.calendar_id)}`);
    if (check.ok) return row.calendar_id;
  }
  // After signing in again, reuse the "Entelechy" calendar made last time rather than making a second one.
  const listed = await call(env, now, f, `/users/me/calendarList?${new URLSearchParams({ minAccessRole: "owner", maxResults: "250" })}`);
  if (listed.ok) {
    const items = ((await listed.json()) as { items?: { id: string; summary?: string; deleted?: boolean }[] }).items ?? [];
    const found = items.find((c) => c.summary === "Entelechy" && !c.deleted);
    if (found) {
      await env.DB.prepare("UPDATE google_auth SET calendar_id = ? WHERE id = 1").bind(found.id).run();
      return found.id;
    }
  }
  const res = await call(env, now, f, "/calendars", {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ summary: "Entelechy", timeZone: HOME_ZONE }),
  });
  if (!res.ok) throw new GoogleError(502, "could not make the Entelechy calendar");
  const id = ((await res.json()) as { id: string }).id;
  await env.DB.prepare("UPDATE google_auth SET calendar_id = ? WHERE id = 1").bind(id).run();
  return id;
}

/** Adds a Chronos block to the Entelechy calendar. Adding it twice is harmless. */
export async function addEvent(env: GoogleEnv, input: unknown, now: number, f: Fetch = fetch): Promise<{ calendarId: string; id: string }> {
  const b = input as { blockId?: unknown; title?: unknown; start?: unknown; end?: unknown };
  if (typeof b?.blockId !== "string" || !/^[0-9a-f-]{36}$/.test(b.blockId)) throw new GoogleError(400, "bad blockId");
  if (typeof b.title !== "string" || !b.title.trim() || b.title.length > 200) throw new GoogleError(400, "bad title");
  if (typeof b.start !== "number" || typeof b.end !== "number" || !(b.end > b.start) || b.end - b.start > 24 * 3_600_000) throw new GoogleError(400, "bad times");
  const calendarId = await ownCalendar(env, now, f);
  const id = eventIdFor(b.blockId);
  const res = await call(env, now, f, `/calendars/${encodeURIComponent(calendarId)}/events`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      id, summary: b.title,
      start: { dateTime: new Date(b.start).toISOString(), timeZone: HOME_ZONE },
      end: { dateTime: new Date(b.end).toISOString(), timeZone: HOME_ZONE },
      description: `Planned in Entelechy (ref ${b.blockId})`,
    }),
  });
  if (!res.ok && res.status !== 409) throw new GoogleError(502, "Google did not add the event");
  return { calendarId, id };
}

/** Deletes any event Dan points at (D-052). Already gone counts as done. */
export async function deleteEvent(env: GoogleEnv, calendarId: string, eventId: string, now: number, f: Fetch = fetch): Promise<void> {
  if (!calendarId || !eventId || eventId.length > 1024) throw new GoogleError(400, "bad event");
  const res = await call(env, now, f, `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404 && res.status !== 410) throw new GoogleError(502, "Google did not delete the event");
}

/** Deletes the event added for a block, if Chronos added one. */
export async function deleteBlockEvent(env: GoogleEnv, blockId: string, now: number, f: Fetch = fetch): Promise<void> {
  const row = await env.DB.prepare("SELECT calendar_id FROM google_auth WHERE id = 1").first<{ calendar_id: string | null }>();
  if (!row?.calendar_id) return;
  await deleteEvent(env, row.calendar_id, eventIdFor(blockId), now, f);
}

/** Moves or renames an event: a Chronos block's (by blockId) or any other (by calendar and event ID). */
export async function updateEvent(env: GoogleEnv, input: unknown, now: number, f: Fetch = fetch): Promise<void> {
  const b = input as { blockId?: unknown; calendarId?: unknown; eventId?: unknown; title?: unknown; start?: unknown; end?: unknown };
  if (typeof b?.start !== "number" || typeof b.end !== "number" || !(b.end > b.start) || b.end - b.start > 24 * 3_600_000) throw new GoogleError(400, "bad times");
  if (b.title !== undefined && (typeof b.title !== "string" || !b.title.trim() || b.title.length > 200)) throw new GoogleError(400, "bad title");
  let calendarId: string;
  let eventId: string;
  if (typeof b.blockId === "string") {
    const row = await env.DB.prepare("SELECT calendar_id FROM google_auth WHERE id = 1").first<{ calendar_id: string | null }>();
    if (!row?.calendar_id) return; // never added to Google
    calendarId = row.calendar_id;
    eventId = eventIdFor(b.blockId);
  } else {
    if (typeof b.calendarId !== "string" || typeof b.eventId !== "string" || !b.calendarId || !b.eventId) throw new GoogleError(400, "bad event");
    calendarId = b.calendarId;
    eventId = b.eventId;
  }
  const res = await call(env, now, f, `/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ...(typeof b.title === "string" ? { summary: b.title } : {}),
      start: { dateTime: new Date(b.start).toISOString(), timeZone: HOME_ZONE },
      end: { dateTime: new Date(b.end).toISOString(), timeZone: HOME_ZONE },
    }),
  });
  if (res.status === 404 && typeof b.blockId === "string") return;
  if (!res.ok) throw new GoogleError(502, "Google did not update the event");
}
