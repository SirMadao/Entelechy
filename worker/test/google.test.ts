import { beforeEach, describe, expect, it } from "vitest";
import { newId } from "../../shared/src/ids";
import { forgetAccessToken, SCOPE, seal, unseal } from "../src/google";
import { handleApi, type Env } from "../src/index";
import { makeD1 } from "./d1-shim";

const ORIGIN = "https://entelechy.example";
const NOW = Date.UTC(2027, 0, 10, 9, 0);
const PASS = "correct horse battery staple";

/** A pretend Google: records calls and answers like the real APIs. */
function fakeGoogle() {
  const calls: { url: string; method: string; body: string }[] = [];
  const events = new Map<string, { id: string; summary: string; start: { dateTime: string }; end: { dateTime: string } }>();
  let refreshOk = true;
  let calendarApiOff = false;
  const f = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    const method = init.method ?? "GET";
    const body = init.body ? String(init.body) : "";
    calls.push({ url, method, body });
    const ok = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });
    if (url === "https://oauth2.googleapis.com/token") {
      const p = new URLSearchParams(body);
      if (p.get("grant_type") === "authorization_code") return ok({ access_token: "a1", refresh_token: "r1", expires_in: 3600, scope: SCOPE });
      return refreshOk ? ok({ access_token: "a2", expires_in: 3600 }) : ok({ error: "invalid_grant" }, 400);
    }
    if (url.startsWith("https://oauth2.googleapis.com/revoke")) return ok({});
    if (url.endsWith("/calendars/primary")) return ok({ id: "dan@example.com" });
    if (url.includes("/users/me/calendarList")) return calendarApiOff ? ok({ error: { code: 403, message: "Google Calendar API has not been used in project 1 before or it is disabled.", errors: [{ reason: "accessNotConfigured" }] } }, 403)
      : ok({ items: [{ id: "dan@example.com", primary: true, selected: true }, { id: "college", selected: true }, { id: "holidays", selected: false }, { id: "ent-cal", selected: true }] });
    if (url.endsWith("/calendars") && method === "POST") return ok({ id: "ent-cal" });
    if (url.endsWith("/calendars/ent-cal")) return ok({ id: "ent-cal" });
    const m = url.match(/\/calendars\/([^/]+)\/events(?:\/([^?]+))?/);
    if (m && method === "POST") {
      const e = JSON.parse(body);
      if (events.has(e.id)) return ok({ error: "duplicate" }, 409);
      events.set(e.id, { ...e, cal: m[1] });
      return ok(e);
    }
    if (m && method === "PATCH") {
      const e = events.get(decodeURIComponent(m[2]!));
      if (!e) return ok({}, 404);
      Object.assign(e, JSON.parse(body));
      return ok(e);
    }
    if (m && method === "DELETE") return events.delete(decodeURIComponent(m[2]!)) ? new Response(null, { status: 204 }) : ok({}, 404);
    if (m && method === "GET") {
      const cal = decodeURIComponent(m[1]!);
      const items = [...events.values()].filter((e) => (e as unknown as { cal: string }).cal === cal);
      if (cal === "primary") items.push({ id: "abc", summary: "Dentist", start: { dateTime: "2027-01-10T15:00:00Z" }, end: { dateTime: "2027-01-10T16:00:00Z" } });
      if (cal === "college") items.push({ id: "p1", summary: "Proof by induction", start: { dateTime: "2027-01-10T09:00:00Z" }, end: { dateTime: "2027-01-10T10:35:00Z" } });
      if (cal === "holidays") items.push({ id: "h1", summary: "Hidden", start: { dateTime: "2027-01-10T09:00:00Z" }, end: { dateTime: "2027-01-10T10:00:00Z" } });
      return ok({ items });
    }
    return ok({ error: "unexpected " + url }, 500);
  }) as typeof fetch;
  return { f, calls, events, failRefresh: () => { refreshOk = false; }, turnApiOff: () => { calendarApiOff = true; } };
}

function setup(withSecrets = true) {
  const g = fakeGoogle();
  const env = { DB: makeD1(), PAIRING_PASSPHRASE: PASS, ASSETS: {}, ...(withSecrets ? { GOOGLE_CLIENT_ID: "cid", GOOGLE_CLIENT_SECRET: "csecret" } : {}) } as unknown as Env;
  const call = (path: string, init: { method?: string; body?: unknown; cookie?: string } = {}) => {
    const headers: Record<string, string> = { origin: ORIGIN };
    if (init.cookie) headers.cookie = init.cookie;
    if (init.body !== undefined) headers["content-type"] = "application/json";
    return handleApi(new Request(ORIGIN + path, { method: init.method ?? "GET", headers, redirect: "manual", ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}) }), env, NOW, g.f);
  };
  const pairDevice = async () => {
    const res = await call("/api/pair", { method: "POST", body: { deviceId: newId(), name: "PC", passphrase: PASS } });
    return res.headers.get("set-cookie")!.split(";")[0]!;
  };
  const connect = async (cookie: string) => {
    const { url } = (await (await call("/api/google/connect", { method: "POST", cookie })).json()) as { url: string };
    const state = new URL(url).searchParams.get("state")!;
    return call(`/api/google/callback?code=c1&state=${state}`);
  };
  return { env, call, pairDevice, connect, g };
}

beforeEach(() => forgetAccessToken());

describe("Google connection (D-052)", () => {
  it("encrypts the refresh token", async () => {
    const sealed = await seal("s", "refresh-me");
    expect(sealed).not.toContain("refresh-me");
    expect(await unseal("s", sealed)).toBe("refresh-me");
    await expect(unseal("other", sealed)).rejects.toThrow();
  });

  it("says when the server has no Google secrets", async () => {
    const { call, pairDevice } = setup(false);
    const cookie = await pairDevice();
    expect(await (await call("/api/google/status", { cookie })).json()).toEqual({ configured: false, connected: false, account: null });
    expect((await call("/api/google/connect", { method: "POST", cookie })).status).toBe(503);
  });

  it("needs a paired device to start, and a fresh one-time state to finish", async () => {
    const { call, pairDevice, connect, env } = setup();
    expect((await call("/api/google/connect", { method: "POST" })).status).toBe(401);
    const bad = await call("/api/google/callback?code=c1&state=made-up");
    expect(bad.headers.get("location")).toBe(`${ORIGIN}/#/chronos?google=expired`);

    const cookie = await pairDevice();
    const { url } = (await (await call("/api/google/connect", { method: "POST", cookie })).json()) as { url: string };
    const u = new URL(url);
    expect(u.searchParams.get("scope")).toBe(SCOPE);
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/api/google/callback`);
    const state = u.searchParams.get("state")!;
    const ok = await call(`/api/google/callback?code=c1&state=${state}`);
    expect(ok.status).toBe(302);
    expect(ok.headers.get("location")).toBe(`${ORIGIN}/#/chronos?google=connected`);
    // The state works once only.
    expect((await call(`/api/google/callback?code=c1&state=${state}`)).headers.get("location")).toMatch(/expired/);
    expect(await (await call("/api/google/status", { cookie })).json()).toEqual({ configured: true, connected: true, account: "dan@example.com" });
    const stored = await env.DB.prepare("SELECT refresh_enc FROM google_auth").first<{ refresh_enc: string }>();
    expect(stored!.refresh_enc).not.toContain("r1");
  });

  it("adds a block once, lists events from every shown calendar, and deletes", async () => {
    const { call, pairDevice, connect, g } = setup();
    const cookie = await pairDevice();
    await connect(cookie);
    const blockId = newId(NOW);
    const add = { blockId, title: "Revision · AQA Maths", start: Date.UTC(2027, 0, 10, 17), end: Date.UTC(2027, 0, 10, 18) };
    expect((await call("/api/google/events", { method: "POST", cookie, body: add })).status).toBe(200);
    expect((await call("/api/google/events", { method: "POST", cookie, body: add })).status).toBe(200); // 409 from Google is fine
    expect(g.events.size).toBe(1);
    expect(g.calls.filter((c) => c.url.endsWith("/calendars") && c.method === "POST")).toHaveLength(1);

    const list = (await (await call(`/api/google/events?from=${Date.UTC(2027, 0, 10)}&to=${Date.UTC(2027, 0, 11)}`, { cookie })).json()) as { events: { title: string; blockId: string | null; calendarId: string }[] };
    expect(list.events.map((e) => [e.title, e.blockId])).toEqual([["Proof by induction", null], ["Dentist", null], ["Revision · AQA Maths", blockId]]);

    // Moving the block moves its event.
    expect((await call("/api/google/events/update", { method: "POST", cookie, body: { blockId, start: add.start + 3_600_000, end: add.end + 3_600_000 } })).status).toBe(200);
    expect([...g.events.values()][0]!.start.dateTime).toBe("2027-01-10T18:00:00.000Z");
    expect((await call("/api/google/events/delete", { method: "POST", cookie, body: { calendarId: "primary", eventId: "abc" } })).status).toBe(200);
    expect((await call("/api/google/events/delete", { method: "POST", cookie, body: { blockId } })).status).toBe(200);
    expect(g.events.size).toBe(0);
    expect((await call("/api/google/events", { method: "POST", cookie, body: { ...add, title: "" } })).status).toBe(400);
  });

  it("says plainly when the Calendar API is turned off", async () => {
    const { call, pairDevice, connect, g } = setup();
    const cookie = await pairDevice();
    await connect(cookie);
    g.turnApiOff();
    const res = await call(`/api/google/events?from=${Date.UTC(2027, 0, 10)}&to=${Date.UTC(2027, 0, 11)}`, { cookie });
    expect(res.status).toBe(502);
    expect(((await res.json()) as { error: string }).error).toMatch(/Calendar API is turned off/);
  });

  it("forgets an expired sign-in so Dan can connect again", async () => {
    const { call, pairDevice, connect, g } = setup();
    const cookie = await pairDevice();
    await connect(cookie);
    forgetAccessToken();
    g.failRefresh();
    const res = await call(`/api/google/events?from=${Date.UTC(2027, 0, 10)}&to=${Date.UTC(2027, 0, 11)}`, { cookie });
    expect(res.status).toBe(409);
    expect((await (await call("/api/google/status", { cookie })).json() as { connected: boolean }).connected).toBe(false);
  });

  it("disconnecting revokes and forgets the token", async () => {
    const { call, pairDevice, connect, g } = setup();
    const cookie = await pairDevice();
    await connect(cookie);
    await call("/api/google/disconnect", { method: "POST", cookie });
    expect(g.calls.some((c) => c.url.startsWith("https://oauth2.googleapis.com/revoke"))).toBe(true);
    expect((await (await call("/api/google/status", { cookie })).json() as { connected: boolean }).connected).toBe(false);
  });
});
