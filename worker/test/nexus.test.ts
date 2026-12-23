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
    const system = body.system as { text: string; cache_control?: unknown }[];
    // The part that never changes comes first and is cached; today's facts come after it.
    expect(system.map((s) => !!s.cache_control)).toEqual([true, false]);
    expect(system[0]!.text).not.toContain("2027");
    expect(body.thinking).toEqual({ type: "between_tools" });
    expect(system[1]!.text).toContain("Today is 2027-01-14");
    expect(system[1]!.text).toContain("Google Calendar: not connected");
    expect((body.tools as { name: string }[]).map((t) => t.name)).toContain("plan_block");
    expect(await holds()).toBe(0);
    expect(await (await call("/api/nexus/status", { cookie })).json()).toMatchObject({ configured: true, requests: 1, spentPence: 2 });
  });

  it("passes on the last few turns so a follow-up makes sense, and refuses any other shape", async () => {
    const { call, cookie, api } = await setup();
    const context = nexusContext([], NOW);
    const turn = { said: "what have I got today", reply: "Today: Maths at 1:40, sir." };
    const send = (history: unknown) => call("/api/nexus/command", { method: "POST", cookie, body: { said: "why so late?", context, history } });
    expect((await send([turn])).status).toBe(200);
    expect(api.sent[0]!.body.messages).toEqual([{ role: "user", content: turn.said }, { role: "assistant", content: turn.reply }, { role: "user", content: "why so late?" }]);
    expect((await send([{ ...turn, role: "system" }])).status).toBe(400);
    expect(api.sent).toHaveLength(1);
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

  it("reads a schedule photo, sending only the photo, the date and activity names (D-067)", async () => {
    const input = { entries: [{ title: "Maths", activity: "", subject: "", day: "monday", start: "09:00", end: "10:00", unsure: false }], todos: [{ title: "Read", day: "2026-12-17", mark: "none" }], note: "" };
    const { call, cookie, api, holds } = await setup({ api: fakeAnthropic({ content: [{ type: "tool_use", id: "t", name: "read_schedule", input }] }) });
    const send = (body: unknown) => call("/api/nexus/schedule", { method: "POST", cookie, body });
    const res = await send({ photoBase64: "/9j/AAAA", activities: ["Gym"], extra: "ignored" });
    expect(await res.json()).toMatchObject({ schedule: input, costPence: 2, capPence: 200 });
    expect(api.sent.map((s) => s.url.split("/v1/")[1])).toEqual(["messages/count_tokens", "messages"]);
    expect(api.sent[1]!.body.messages).toEqual([{ role: "user", content: [
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "/9j/AAAA" } },
      { type: "text", text: "Today is Thursday 2027-01-14.\nActivity names: Gym" },
    ] }]);
    expect(await holds()).toBe(0);
    expect((await send({ photoBase64: "iVBORw0", activities: [] })).status).toBe(400);
    expect((await send({ photoBase64: "/9j/AAAA", activities: [{ secret: 1 }] })).status).toBe(400);
    expect((await send({ photoBase64: "/9j/" + "A".repeat(6_000_000), activities: [] })).status).toBe(413);
    expect((await call("/api/nexus/schedule", { method: "POST", body: { photoBase64: "/9j/AAAA", activities: [] } })).status).toBe(401);
    expect(api.sent.length).toBe(2);
  });

  it("refuses a schedule that was cut off part-way, but still counts its cost, and stops at the cap", async () => {
    const { call, cookie, env, api } = await setup({ api: fakeAnthropic({ stop_reason: "max_tokens" }) });
    const send = () => call("/api/nexus/schedule", { method: "POST", cookie, body: { photoBase64: "/9j/AAAA", activities: [] } });
    expect((await send()).status).toBe(422);
    expect(await (await call("/api/nexus/status", { cookie })).json()).toMatchObject({ requests: 1, spentPence: 2 });
    await env.DB.prepare("UPDATE nexus_spend SET spent = ?").bind(capMicroUsd() - 100).run();
    expect((await send()).status).toBe(402);
    expect(api.sent.filter((s) => s.url.endsWith("/messages")).length).toBe(1);
  });

  it("writes up the week only from numbers and short names", async () => {
    const { call, cookie, api } = await setup({ api: fakeAnthropic({ content: [{ type: "text", text: "A strong week, Daniel." }] }) });
    const facts = { from: "2027-01-11", to: "2027-01-17", focusMinutes: 240, focusDays: 2, bestDay: null, blocksPlanned: 2, blocksKept: 1, papersLogged: 1, topicsRevised: 2, workouts: 1, morningStretches: 1, nightStretches: 0, xpGained: 330, levelBefore: 4, levelAfter: 5, neglected: ["Vectors"], nextExam: null };
    expect(await (await call("/api/nexus/summary", { method: "POST", cookie, body: { facts } })).json()).toMatchObject({ text: "A strong week, Daniel." });
    expect((await call("/api/nexus/summary", { method: "POST", cookie, body: { facts: { ...facts, mood: "low" } } })).status).toBe(400);
    expect(api.sent.length).toBe(1);
  });

  /** Anthropic's streamed answer: words first, then a tool call. `cut` drops the connection after the words. */
  function streaming(opts: { cut?: boolean } = {}) {
    const events: Record<string, unknown>[] = [
      { type: "message_start", message: { id: "m", type: "message", role: "assistant", model: "claude-sonnet-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1000, cache_read_input_tokens: 2000, cache_creation_input_tokens: 0, output_tokens: 1 } } },
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Three sets, " } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "ready to confirm, sir." } },
      { type: "content_block_stop", index: 0 },
      ...(opts.cut ? [] : [
        { type: "content_block_start", index: 1, content_block: { type: "tool_use", id: "t", name: "log_stretch", input: {} } },
        { type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"kind":"night"}' } },
        { type: "content_block_stop", index: 1 },
        { type: "message_delta", delta: { stop_reason: "tool_use", stop_sequence: null }, usage: { output_tokens: 100 } },
        { type: "message_stop" },
      ]),
    ];
    const sent: Sent[] = [];
    const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
      sent.push({ url: String(input instanceof Request ? input.url : input), body: JSON.parse(String(init?.body)) as Record<string, unknown> });
      return new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), { headers: { "content-type": "text/event-stream" } });
    }) as typeof fetch;
    return { f, sent };
  }
  const lines = async (res: Response) => (await res.text()).trim().split("\n").map((l) => JSON.parse(l) as Record<string, unknown>);

  it("streams the words before the tool calls, then the same answer as an ordinary request", async () => {
    const { call, cookie, holds, env } = await setup({ api: streaming() });
    const res = await call("/api/nexus/command", { method: "POST", cookie, body: { said: "night stretch please", context: nexusContext([], NOW), stream: true } });
    const got = await lines(res);
    expect(got.slice(0, 3)).toEqual([{ text: "Three sets, " }, { text: "ready to confirm, sir." }, { textEnd: true }]);
    expect(got[3]!.done).toMatchObject({ reply: "Three sets, ready to confirm, sir.", tools: [{ name: "log_stretch", input: { kind: "night" } }] });
    expect(await holds()).toBe(0);
    // 1,000 fresh tokens at $2, 2,000 cached at a twentieth of that, 100 out at $10.
    expect((await env.DB.prepare("SELECT spent FROM nexus_spend").first<{ spent: number }>())!.spent).toBe(2000 + 200 + 1000);
  });

  it("counts a reply that was cut off at the most it could have cost", async () => {
    const { call, cookie, holds, env } = await setup({ api: streaming({ cut: true }) });
    const got = await lines(await call("/api/nexus/command", { method: "POST", cookie, body: { said: "night stretch please", context: nexusContext([], NOW), stream: true } }));
    expect(got.at(-1)!.error).toBeTruthy();
    expect(await holds()).toBe(0);
    expect((await env.DB.prepare("SELECT spent FROM nexus_spend").first<{ spent: number }>())!.spent).toBeGreaterThan(20_000);
  });

  it("reports the £2 cap in a streamed answer too", async () => {
    const { call, cookie, env, api } = await setup();
    await env.DB.prepare("INSERT INTO nexus_spend (month, spent, requests) VALUES ('2027-01', ?, 99)").bind(capMicroUsd() - 100).run();
    const got = await lines(await call("/api/nexus/command", { method: "POST", cookie, body: { said: "hello there", context: nexusContext([], NOW), stream: true } }));
    expect(got).toEqual([expect.objectContaining({ status: 402, capPence: 200 })]);
    expect(api.sent).toEqual([]);
  });

  it("gives a paired device its calendar, and says when Google is not connected", async () => {
    const { call, cookie } = await setup();
    expect((await call("/api/nexus/calendar")).status).toBe(401);
    expect(await (await call("/api/nexus/calendar", { cookie })).json()).toEqual({ events: null });
  });
});
