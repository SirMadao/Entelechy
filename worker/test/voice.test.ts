import { describe, expect, it } from "vitest";
import { newId } from "../../shared/src/ids";
import { creditsLeft, MAX_LINE, PAID_VOICE } from "../../shared/src/nexus/voice";
import { handleApi, type Env } from "../src/index";
import { makeD1 } from "./d1-shim";

const ORIGIN = "https://entelechy.example";
const NOW = Date.UTC(2026, 11, 23, 18);
const RESET = Date.UTC(2027, 0, 23);
const MP3 = new Uint8Array([255, 251, 0, 128, 7]);

/** A stand-in for ElevenLabs. */
function fakeEleven(o: { used?: number; refuse?: { status: number; code: string }; noUser?: boolean } = {}) {
  const spoken: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[] = [];
  const f = (async (url: string, init: RequestInit = {}) => {
    if (url.endsWith("/user/subscription")) {
      if (o.noUser) return Response.json({ detail: { code: "insufficient_permissions" } }, { status: 403 });
      return Response.json({ character_count: o.used ?? 100, character_limit: 40_000, next_character_count_reset_unix: RESET / 1000 });
    }
    spoken.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
    if (o.refuse) return Response.json({ detail: { code: o.refuse.code, message: "private detail" } }, { status: o.refuse.status });
    return new Response(MP3, { headers: { "content-type": "audio/mpeg", "character-cost": "12" } });
  }) as unknown as typeof fetch;
  return { f, spoken };
}

async function setup(o: Parameters<typeof fakeEleven>[0] & { key?: boolean } = {}) {
  const env = { DB: makeD1(), PAIRING_PASSPHRASE: "pass", ASSETS: {}, ...(o.key === false ? {} : { ELEVENLABS_API_KEY: "el-test" }) } as unknown as Env;
  const api = fakeEleven(o);
  const call = async (path: string, method = "GET", body?: unknown, cookie = "", now = NOW) => {
    const work: Promise<unknown>[] = [];
    const res = await handleApi(new Request(ORIGIN + path, { method, headers: { origin: ORIGIN, cookie }, ...(body ? { body: JSON.stringify(body) } : {}) }), env, now, api.f, (w) => work.push(w));
    await Promise.all(work);
    return res;
  };
  const cookie = (await call("/api/pair", "POST", { deviceId: newId(), name: "PC", passphrase: "pass" })).headers.get("set-cookie")!.split(";")[0]!;
  const say = (text: unknown, now = NOW) => call("/api/nexus/voice", "POST", { text }, cookie, now);
  const status = async () => (await call("/api/nexus/voice", "GET", undefined, cookie)).json();
  return { env, api, call, say, status };
}

describe("Nexus's paid voice on the Worker (D-091)", () => {
  it("speaks for paired devices only, and sends only the words", async () => {
    const { api, call, say } = await setup();
    expect((await call("/api/nexus/voice", "POST", { text: "Hello" })).status).toBe(401);
    expect(api.spoken).toEqual([]);
    const res = await say("  Good evening,\n sir. ");
    expect(res.headers.get("content-type")).toBe("audio/mpeg");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(MP3);
    expect(api.spoken[0]!.url).toContain(PAID_VOICE.id);
    expect(api.spoken[0]!.headers["xi-api-key"]).toBe("el-test");
    expect(api.spoken[0]!.body).toEqual({ text: "Good evening, sir.", model_id: "eleven_flash_v2_5", language_code: "en" });
  });

  it("never pays twice for the same line", async () => {
    const { api, say } = await setup();
    await say("Good evening, sir.");
    expect(new Uint8Array(await (await say("Good evening, sir.")).arrayBuffer())).toEqual(MP3);
    expect(api.spoken.length).toBe(1);
    await say("Good night, sir.");
    expect(api.spoken.length).toBe(2);
  });

  it("counts credits between checks", async () => {
    const { env, say } = await setup();
    await say("One, sir.");
    await say("Two, sir.");
    expect(await env.DB.prepare("SELECT used FROM voice_credits").first()).toEqual({ used: 112 });
  });

  it("stops asking once the credits are gone, still says kept lines, and starts again after the reset", async () => {
    const o = { used: 100 };
    const { api, say, status } = await setup(o);
    await say("Kept, sir.");
    o.used = 40_000;
    expect(await status()).toEqual({ configured: true, credits: { used: 40_000, limit: 40_000, resetsAt: RESET } });
    const res = await say("New, sir.");
    expect(res.status).toBe(402);
    expect(await res.json()).toMatchObject({ resetsAt: RESET });
    expect((await say("Kept, sir.")).status).toBe(200);
    expect(api.spoken.length).toBe(1);
    expect((await say("New, sir.", RESET)).status).toBe(200);
  });

  it("explains refusals without passing on ElevenLabs' own words", async () => {
    for (const [refuse, status, words] of [
      [{ status: 401, code: "quota_exceeded" }, 402, "run out"],
      [{ status: 401, code: "invalid_api_key" }, 503, "refused the key"],
      [{ status: 404, code: "voice_not_found" }, 503, "My Voices"],
      [{ status: 403, code: "insufficient_permissions" }, 503, "Text to Speech"],
      [{ status: 429, code: "rate_limit_exceeded" }, 502, "just now"],
    ] as const) {
      const res = await (await setup({ refuse })).say("Hello, sir.");
      const text = await res.text();
      expect(res.status).toBe(status);
      expect(text).toContain(words);
      expect(text).not.toContain("private detail");
    }
  });

  it("works without permission to read the credits, and without a key says so", async () => {
    const noUser = await setup({ noUser: true });
    expect((await noUser.say("Hello, sir.")).status).toBe(200);
    expect(await noUser.status()).toEqual({ configured: true, credits: null });
    const noKey = await setup({ key: false });
    expect(await noKey.status()).toEqual({ configured: false, credits: null });
    expect((await noKey.say("Hello, sir.")).status).toBe(503);
    expect(noKey.api.spoken).toEqual([]);
  });

  it("refuses empty and very long lines", async () => {
    const { api, say } = await setup();
    for (const bad of ["  ", 7, "a".repeat(MAX_LINE + 1)]) expect((await say(bad)).status).toBe(400);
    expect(api.spoken).toEqual([]);
  });
});

it("says what is left in plain words", () => {
  expect(creditsLeft({ used: 10_000, limit: 40_000, resetsAt: RESET })).toBe("30,000 of 40,000 voice credits left (75%) until 23 January");
});
