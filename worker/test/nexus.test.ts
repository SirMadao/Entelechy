import { describe, expect, it } from "vitest";
import { londonInstant } from "../../shared/src/chronos";
import { newId } from "../../shared/src/ids";
import { capMicroUsd, nexusContext } from "../../shared/src/nexus";
import { handleApi, type Env } from "../src/index";
import { makeD1 } from "./d1-shim";

const ORIGIN = "https://entelechy.example";
const NOW = londonInstant("2027-01-14", 10 * 60);
const PASS = "correct horse battery staple";

interface Sent { url: string; body: Record<string, unknown> }

/** A stand-in for Anthropic's API, answering through the real SDK. */
function fakeAnthropic(reply: { content?: unknown[]; usage?: { input_tokens: number; output_tokens: number }; status?: number; stop_reason?: string; countTokens?: number } = {}) {
  const sent: Sent[] = [];
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input);
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    sent.push({ url, body });
    if (reply.status) return Response.json({ type: "error", error: { type: "authentication_error", message: "invalid x-api-key" } }, { status: reply.status });
    if (url.endsWith("/v1/messages/count_tokens")) return Response.json({ input_tokens: reply.countTokens ?? 5000 });
    return Response.json({
      id: "msg_1", type: "message", role: "assistant", model: "claude-sonnet-5-5",
      content: reply.content ?? [{ type: "text", text: "Ready to confirm." }],
      stop_reason: reply.stop_reason ?? "end_turn", stop_sequence: null,
      usage: reply.usage ?? { input_tokens: 4000, output_tokens: 600 },
    });
  }) as typeof fetch;
  return { f, sent };
}

async function setup(opts: { key?: boolean; api?: ReturnType<typeof fakeAnthropic> } = {}) {
  const env = { DB: makeD1(), PAIRING_PASSPHRASE: PASS, ASSETS: {}, ...(opts.key === false ? {} : { ANTHROPIC_API_KEY: "sk-test" }) } as unknown as Env;
  const api = opts.api ?? fakeAnthropic();
  const call = (path: string, init: { method?: string; body?: unknown; cookie?: string } = {}) => {
    const headers: Record<string, string> = { origin: ORIGIN };
    if (init.cookie) headers.cookie = init.cookie;
    if (init.body !== undefined) headers["content-type"] = "application/json";
    return handleApi(new Request(ORIGIN + path, { method: init.method ?? "GET", headers, ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}) }), env, NOW, api.f);
  };
  const res = await call("/api/pair", { method: "POST", body: { deviceId: newId(), name: "PC", passphrase: PASS } });
  const cookie = res.headers.get("set-cookie")!.split(";")[0]!;
  const context = nexusContext([], NOW);
  const ask = (said: string, ctx: unknown = context) => call("/api/nexus/command", { method: "POST", cookie, body: { said, context: ctx } });
  const holds = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM nexus_holds").first<{ n: number }>())!.n;
  return { env, api, call, cookie, ask, holds };
}

describe("Nexus's language layer on the Worker (D-057)", () => {
  it("needs a paired device", async () => {
    const { call } = await setup();
    expect((await call("/api/nexus/status")).status).toBe(401);
  });

  it("says when the API key is not set up, without calling anyone", async () => {
    const { call, cookie, ask, api } = await setup({ key: false });
    expect(await (await call("/api/nexus/status", { cookie })).json()).toMatchObject({ configured: false, spentPence: 0, capPence: 200 });
    expect((await ask("hello")).status).toBe(503);
    expect(api.sent).toEqual([]);
  });

  it("sends what Dan said with the checked context to Claude Sonnet 5.5, and returns only Nexus's own tools", async () => {
    const api = fakeAnthropic({ content: [
      { type: "text", text: "Three sets, ready to confirm." },
      { type: "tool_use", id: "t1", name: "log_workout", input: { exercises: [{ name: "Push-ups", sets: [{ reps: 15 }] }] } },
      { type: "tool_use", id: "t2", name: "delete_everything", input: {} },
    ] });
    const { ask, call, cookie, holds } = await setup({ api });
    const res = await ask("log some push-ups please");
    expect(res.status).toBe(200);
    const data = (await res.json()) as Record<string, unknown>;
    expect(data).toMatchObject({ reply: "Three sets, ready to confirm.", tools: [{ name: "log_workout" }], source: { provider: "Anthropic", model: "Claude Sonnet 5.5" }, costPence: 2 });
    expect((data.tools as unknown[]).length).toBe(1);
    const body = api.sent[0]!.body;
    expect(api.sent[0]!.url).toBe("https://api.anthropic.com/v1/messages");
    expect(body.model).toBe("claude-sonnet-5-5");
    expect(body.messages).toEqual([{ role: "user", content: "log some push-ups please" }]);
    expect(String(body.system)).toContain("Today is 2027-01-14");
    expect(String(body.system)).toContain("Google Calendar: not connected");
    expect((body.tools as { name: string }[]).map((t) => t.name)).toContain("plan_block");
    expect(await holds()).toBe(0);
    expect(await (await call("/api/nexus/status", { cookie })).json()).toMatchObject({ configured: true, requests: 1, spentPence: 2 });
  });

  it("refuses a context with anything extra, before calling the model", async () => {
    const { ask, api } = await setup();
    const ctx = { ...nexusContext([], NOW), recovery: ["knee sore"] };
    expect((await ask("how am I", ctx)).status).toBe(400);
    expect((await ask("x".repeat(1001))).status).toBe(400);
    expect(api.sent).toEqual([]);
  });

  it("stops at the £2 cap and falls back, without calling the model", async () => {
    const { ask, env, api } = await setup();
    await env.DB.prepare("INSERT INTO nexus_spend (month, spent, requests) VALUES ('2027-01', ?, 99)").bind(capMicroUsd() - 100).run();
    const res = await ask("hello");
    expect(res.status).toBe(402);
    expect(await res.json()).toMatchObject({ capPence: 200 });
    expect(api.sent).toEqual([]);
  });

  it("holds the worst case while a request is in flight, so two devices cannot overshoot", async () => {
    const { ask, env, api } = await setup();
    // Just enough room for one request's worst case.
    await env.DB.prepare("INSERT INTO nexus_spend (month, spent, requests) VALUES ('2027-01', ?, 0)").bind(capMicroUsd() - 100_000).run();
    await env.DB.prepare("INSERT INTO nexus_holds (id, month, micro, at) VALUES ('other', '2027-01', 90000, ?)").bind(NOW - 1000).run();
    expect((await ask("hello")).status).toBe(402);
    // A hold left by a request that never finished stops counting after ten minutes.
    await env.DB.prepare("UPDATE nexus_holds SET at = ?").bind(NOW - 11 * 60_000).run();
    expect((await ask("hello")).status).toBe(200);
    expect(api.sent.length).toBe(1);
  });

  it("charges nothing when Anthropic refuses the request, and releases the hold", async () => {
    const { ask, call, cookie, holds } = await setup({ api: fakeAnthropic({ status: 401 }) });
    const res = await ask("hello");
    expect(res.status).toBe(502);
    expect(((await res.json()) as { error: string }).error).toContain("ANTHROPIC_API_KEY");
    expect(await holds()).toBe(0);
    expect(await (await call("/api/nexus/status", { cookie })).json()).toMatchObject({ requests: 0, spentPence: 0 });
  });

  it("drafts a paper's mapping, refusing papers over the price step", async () => {
    const tool = { type: "tool_use", id: "t", name: "map_paper", input: { parts: [{ label: "1", marks: 3, topics: ["H5"] }] } };
    const { call, cookie, api } = await setup({ api: fakeAnthropic({ content: [tool] }) });
    const res = await call("/api/nexus/mapping", { method: "POST", cookie, body: { subject: "aqa-7357", component: "P1", paperText: "1 Find ∫x e^x dx [3]" } });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ mapping: { parts: [{ label: "1", marks: 3, topics: ["H5"] }] } });
    expect(api.sent.map((s) => s.url)).toEqual(["https://api.anthropic.com/v1/messages/count_tokens", "https://api.anthropic.com/v1/messages"]);
    expect(JSON.stringify(api.sent[1]!.body.messages)).toContain("H5: Integration by substitution and by parts");

    const big = await setup({ api: fakeAnthropic({ countTokens: 120_000 }) });
    expect((await big.call("/api/nexus/mapping", { method: "POST", cookie: big.cookie, body: { subject: "aqa-7357", component: "P1", pdfBase64: "JVBERi0=" } })).status).toBe(413);
    expect(big.api.sent.length).toBe(1);
    expect((await call("/api/nexus/mapping", { method: "POST", cookie, body: { subject: "aqa-7357", component: "P9", paperText: "x" } })).status).toBe(400);
  });

  it("writes up the week only from numbers and short names", async () => {
    const { call, cookie, api } = await setup({ api: fakeAnthropic({ content: [{ type: "text", text: "A strong week, Daniel." }] }) });
    const facts = { from: "2027-01-11", to: "2027-01-17", focusMinutes: 240, focusDays: 2, bestDay: null, blocksPlanned: 2, blocksKept: 1, papersLogged: 1, topicsRevised: 2, workouts: 1, morningStretches: 1, nightStretches: 0, xpGained: 330, levelBefore: 4, levelAfter: 5, neglected: ["Vectors"], nextExam: null };
    expect(await (await call("/api/nexus/summary", { method: "POST", cookie, body: { facts } })).json()).toMatchObject({ text: "A strong week, Daniel." });
    expect((await call("/api/nexus/summary", { method: "POST", cookie, body: { facts: { ...facts, mood: "low" } } })).status).toBe(400);
    expect(api.sent.length).toBe(1);
  });
});
