import { describe, expect, it } from "vitest";
import { newId } from "../../shared/src/ids";
import { handleApi, type Env } from "../src/index";
import { makeD1 } from "./d1-shim";

const ORIGIN = "https://entelechy.example";
const NOW = Date.UTC(2027, 0, 10, 9, 0);
const PASS = "correct horse battery staple";

function setup() {
  const env = { DB: makeD1(), PAIRING_PASSPHRASE: PASS, ASSETS: {} } as unknown as Env;
  const call = (path: string, init: { method?: string; body?: unknown; cookie?: string; origin?: string | null } = {}) => {
    const headers: Record<string, string> = {};
    if (init.cookie) headers.cookie = init.cookie;
    if (init.origin !== null) headers.origin = init.origin ?? ORIGIN;
    if (init.body !== undefined) headers["content-type"] = "application/json";
    return handleApi(
      new Request(ORIGIN + path, { method: init.method ?? "GET", headers, ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}) }),
      env,
      NOW,
    );
  };
  const pairDevice = async (name: string, deviceId = newId()) => {
    const res = await call("/api/pair", { method: "POST", body: { deviceId, name, passphrase: PASS } });
    expect(res.status).toBe(200);
    const setCookie = res.headers.get("set-cookie")!;
    return { deviceId, cookie: setCookie.split(";")[0]!, setCookie };
  };
  return { call, pairDevice };
}

const record = (deviceId: string, over: Record<string, unknown> = {}) => ({
  id: newId(NOW),
  kind: "timer.event",
  ref: newId(NOW),
  deviceId,
  createdAt: NOW,
  body: { type: "start", at: NOW },
  ...over,
});

describe("pairing", () => {
  it("gives a paired device a safe cookie", async () => {
    const { pairDevice, call } = setup();
    const pc = await pairDevice("PC");
    expect(pc.setCookie).toMatch(/HttpOnly/);
    expect(pc.setCookie).toMatch(/Secure/);
    expect(pc.setCookie).toMatch(/SameSite=Strict/);
    const me = await (await call("/api/me", { cookie: pc.cookie })).json();
    expect(me).toEqual({ device: { id: pc.deviceId, name: "PC" } });
  });

  it("refuses a wrong passphrase, then limits attempts", async () => {
    const { call } = setup();
    const attempt = () => call("/api/pair", { method: "POST", body: { deviceId: newId(), name: "x", passphrase: "nope" } });
    for (let i = 0; i < 10; i++) expect((await attempt()).status).toBe(401);
    expect((await attempt()).status).toBe(429);
  });

  it("refuses unpaired devices and cross-site requests", async () => {
    const { call, pairDevice } = setup();
    expect((await call("/api/sync/pull")).status).toBe(401);
    const pc = await pairDevice("PC");
    expect((await call("/api/sync/push", { method: "POST", cookie: pc.cookie, body: { records: [] }, origin: "https://evil.example" })).status).toBe(403);
    expect((await call("/api/sync/push", { method: "POST", cookie: pc.cookie, body: { records: [] }, origin: null })).status).toBe(403);
  });

  it("stops recognising a revoked device", async () => {
    const { call, pairDevice } = setup();
    const pc = await pairDevice("PC");
    const phone = await pairDevice("iPhone");
    const r = await call(`/api/devices/${phone.deviceId}/revoke`, { method: "POST", cookie: pc.cookie });
    expect(await r.json()).toEqual({ revoked: true });
    expect((await call("/api/me", { cookie: phone.cookie })).status).toBe(401);
  });

  it("is off until the passphrase secret is set", async () => {
    const env = { DB: makeD1(), ASSETS: {} } as unknown as Env;
    const res = await handleApi(new Request(ORIGIN + "/api/pair", { method: "POST", headers: { origin: ORIGIN }, body: "{}" }), env, NOW);
    expect(res.status).toBe(503);
  });
});

describe("push and pull", () => {
  it("moves records from one device to another, once", async () => {
    const { call, pairDevice } = setup();
    const pc = await pairDevice("PC");
    const phone = await pairDevice("iPhone");
    const r1 = record(phone.deviceId);
    const r2 = record(phone.deviceId, { kind: "timer.confirm", body: {} });

    const pushed = await (await call("/api/sync/push", { method: "POST", cookie: phone.cookie, body: { records: [r1, r2] } })).json();
    expect(pushed).toEqual({ accepted: [r1.id, r2.id], rejected: [] });
    // Resending (e.g. the reply was lost) changes nothing.
    await call("/api/sync/push", { method: "POST", cookie: phone.cookie, body: { records: [r1] } });

    const pulled = await (await call("/api/sync/pull?after=0", { cookie: pc.cookie })).json();
    expect(pulled.records.map((r: { id: string }) => r.id)).toEqual([r1.id, r2.id]);
    expect(pulled.records[0]).toMatchObject({ ...r1, seq: 1 });
    expect(pulled.more).toBe(false);

    const again = await (await call(`/api/sync/pull?after=${pulled.last}`, { cookie: pc.cookie })).json();
    expect(again).toEqual({ records: [], last: pulled.last, more: false });
  });

  it("pages through large pulls", async () => {
    const { call, pairDevice } = setup();
    const pc = await pairDevice("PC");
    const records = Array.from({ length: 7 }, () => record(pc.deviceId));
    await call("/api/sync/push", { method: "POST", cookie: pc.cookie, body: { records } });
    const page1 = await (await call("/api/sync/pull?after=0&limit=5", { cookie: pc.cookie })).json();
    expect(page1.records).toHaveLength(5);
    expect(page1.more).toBe(true);
    const page2 = await (await call(`/api/sync/pull?after=${page1.last}&limit=5`, { cookie: pc.cookie })).json();
    expect(page2.records).toHaveLength(2);
    expect(page2.more).toBe(false);
  });

  it("accepts another paired device's records, so a restore can bring them back", async () => {
    const { call, pairDevice } = setup();
    const pc = await pairDevice("PC");
    const phone = await pairDevice("iPhone");
    await call(`/api/devices/${phone.deviceId}/revoke`, { method: "POST", cookie: pc.cookie });
    // Even a revoked (lost) phone's records can be re-sent from the PC's export.
    const fromPhone = record(phone.deviceId);
    const res = await (await call("/api/sync/push", { method: "POST", cookie: pc.cookie, body: { records: [fromPhone] } })).json();
    expect(res).toEqual({ accepted: [fromPhone.id], rejected: [] });
  });

  it("rejects invalid records and records from a device never paired here", async () => {
    const { call, pairDevice } = setup();
    const pc = await pairDevice("PC");
    const good = record(pc.deviceId);
    const forged = record(newId());
    const res = await (await call("/api/sync/push", {
      method: "POST", cookie: pc.cookie, body: { records: [good, forged, { id: "x" }, record(pc.deviceId, { body: { type: "jump", at: NOW } })] },
    })).json();
    expect(res.accepted).toEqual([good.id]);
    expect(res.rejected.map((r: { problem: string }) => r.problem)).toEqual([
      "record belongs to a device never paired here", "bad id", "bad timer event type",
    ]);
  });
});
