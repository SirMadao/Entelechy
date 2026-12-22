import { describe, expect, it, vi } from "vitest";
import { newId } from "../../shared/src/ids";
import { isPushEndpoint, sendDueAlerts } from "../src/alerts";
import { handleApi, type Env } from "../src/index";
import { makeD1 } from "./d1-shim";

const ORIGIN = "https://entelechy.example";
const NOW = Date.UTC(2027, 0, 10, 9, 0);
const APPLE = "https://web.push.apple.com/abc";
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function setup() {
  const env = { DB: makeD1(), PAIRING_PASSPHRASE: "p", ASSETS: {} } as unknown as Env;
  const call = (path: string, method = "GET", body?: unknown, cookie = "") =>
    handleApi(new Request(ORIGIN + path, { method, headers: { origin: ORIGIN, cookie }, ...(body ? { body: JSON.stringify(body) } : {}) }), env, NOW);
  const id = newId();
  const paired = await call("/api/pair", "POST", { deviceId: id, name: "iPhone", passphrase: "p" });
  const cookie = paired.headers.get("set-cookie")!.split(";")[0]!;
  const plan = (at: unknown, endpoint: unknown = APPLE) => call("/api/alerts", "PUT", { at, endpoint }, cookie);
  const sent: { url: string; at: number; headers: Record<string, string> }[] = [];
  let clock = NOW;
  let status = 201;
  /** One cron run starting at `at`; `during` happens while it waits. */
  const run = async (at: number, during?: () => Promise<unknown>) => {
    clock = at;
    const f = (async (url: string, init: RequestInit) => {
      sent.push({ url, at: clock, headers: init.headers as Record<string, string> });
      return new Response(null, { status });
    }) as unknown as typeof fetch;
    await sendDueAlerts(env, ORIGIN, () => clock, f, async (ms) => { await during?.(); clock += ms; });
  };
  return { env, call, cookie, id, plan, run, sent, refuse: () => { status = 410; } };
}

describe("focus timer alerts", () => {
  it("only calls the browsers' push services", () => {
    expect(isPushEndpoint(APPLE)).toBe(true);
    expect(isPushEndpoint("https://wns2-db5p.notify.windows.com/w/?token=x")).toBe(true);
    expect(isPushEndpoint("https://fcm.googleapis.com/fcm/send/x")).toBe(true);
    for (const bad of ["http://web.push.apple.com/a", "https://evil.example/fcm.googleapis.com", "https://fcm.googleapis.com.evil.example/", "https://web.push.apple.com:8443/", "", null]) {
      expect(isPushEndpoint(bad)).toBe(false);
    }
  });

  it("needs a paired device and sensible times", async () => {
    const { call, plan } = await setup();
    expect((await call("/api/alerts", "PUT", { at: [] })).status).toBe(401);
    expect((await plan([NOW + 1000], "https://evil.example/")).status).toBe(400);
    expect((await plan([NOW + 25 * 3_600_000])).status).toBe(400);
    expect((await plan(["soon"])).status).toBe(400);
    expect((await plan([])).status).toBe(200);
  });

  it("sends once, on the second, signed with the key the device was given", async () => {
    const { call, cookie, plan, run, sent } = await setup();
    const { key } = (await (await call("/api/alerts/key", "GET", undefined, cookie)).json()) as { key: string };
    const due = NOW + 25 * 60_000 + 34_000;
    expect((await plan([due])).status).toBe(200);
    await run(NOW + 24 * 60_000);
    expect(sent).toHaveLength(0);
    await run(NOW + 25 * 60_000);
    await run(NOW + 26 * 60_000);
    expect(sent.map((s) => [s.url, s.at])).toEqual([[APPLE, due]]);

    const [, t, k] = /^vapid t=(.+), k=(.+)$/.exec(sent[0]!.headers.authorization!)!;
    expect(k).toBe(key);
    const [head, claims, signature] = t!.split(".") as [string, string, string];
    expect(JSON.parse(new TextDecoder().decode(bytes(claims)))).toMatchObject({ aud: "https://web.push.apple.com", sub: ORIGIN });
    const pub = await crypto.subtle.importKey("raw", bytes(key), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    expect(await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pub, bytes(signature), new TextEncoder().encode(`${head}.${claims}`))).toBe(true);
  });

  it("a new plan replaces the old one, even while the server is waiting to send", async () => {
    const { plan, run, sent } = await setup();
    await plan([NOW + 30_000]);
    await plan([NOW + 40_000]);
    await run(NOW, () => plan([]));
    expect(sent).toHaveLength(0);
  });

  it("drops stale alerts and ignores revoked devices", async () => {
    const { call, cookie, id, plan, run, sent } = await setup();
    await plan([NOW]);
    await run(NOW + 11 * 60_000);
    await plan([NOW + 60_000]);
    await call(`/api/devices/${id}/revoke`, "POST", {}, cookie);
    await run(NOW + 60_000);
    expect(sent).toHaveLength(0);
  });

  it("survives a refused push without trying again", async () => {
    const { plan, run, sent, refuse } = await setup();
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    refuse();
    await plan([NOW]);
    await run(NOW);
    await run(NOW + 60_000);
    expect(sent).toHaveLength(1);
    quiet.mockRestore();
  });
});
