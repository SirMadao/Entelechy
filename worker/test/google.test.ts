import { beforeEach, describe, expect, it } from "vitest";
import { newId } from "../../shared/src/ids";
import { forgetAccessToken, SCOPE, SHEETS_SCOPE, seal, unseal } from "../src/google";
import { handleApi, type Env } from "../src/index";
import { makeD1 } from "./d1-shim";
import { fakeGoogle } from "./fake-google";

const ORIGIN = "https://entelechy.example";
const NOW = Date.UTC(2027, 0, 10, 9, 0);
const PASS = "correct horse battery staple";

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
    expect(u.searchParams.get("scope")).toBe(`${SCOPE} ${SHEETS_SCOPE}`);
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
    // Long enough that random sealed text cannot contain it by chance, as "r1" once did.
    expect(stored!.refresh_enc).not.toContain("fake-refresh-token");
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
