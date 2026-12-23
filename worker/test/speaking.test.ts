import { describe, expect, it } from "vitest";
import { newId } from "../../shared/src/ids";
import { handleApi, type Env } from "../src/index";
import { KEEP_FOR_VOICE, mostCredits } from "../../shared/src/speaking";
import { makeD1 } from "./d1-shim";

const ORIGIN = "https://entelechy.example";
const NOW = Date.UTC(2026, 11, 23, 18);

/** A stand-in for ElevenLabs and Anthropic. */
async function setup(o: { used?: number; refuse?: { status: number; code: string }; keys?: boolean; tool?: unknown; stop?: string } = {}) {
  const env = { DB: makeD1(), PAIRING_PASSPHRASE: "pass", ASSETS: {}, ...(o.keys === false ? {} : { ELEVENLABS_API_KEY: "el-test", ANTHROPIC_API_KEY: "sk-test" }) } as unknown as Env;
  const heard: FormData[] = [], read: Record<string, unknown>[] = [];
  const f = (async (url: string | URL | Request, init: RequestInit = {}) => {
    const to = String(url instanceof Request ? url.url : url);
    if (to.endsWith("/user/subscription")) return Response.json({ character_count: o.used ?? 0, character_limit: 40_000, next_character_count_reset_unix: Date.UTC(2027, 0, 23) / 1000 });
    if (to.endsWith("/speech-to-text")) {
      heard.push(init.body as FormData);
      if (o.refuse) return Response.json({ detail: { code: o.refuse.code, message: "private detail" } }, { status: o.refuse.status });
      return Response.json({ text: "So, um, maps.", words: [
        { text: "So,", type: "word", start: 0.1, end: 0.3 }, { text: " ", type: "spacing", start: 0.3, end: 0.4 }, { text: "um,", type: "word", start: 0.4, end: 0.6 },
        { text: "(laughs)", type: "audio_event", start: 0.6, end: 0.9 }, { text: "maps.", type: "word", start: 1, end: 1.4 }, { text: "lost", type: "word" }] });
    }
    read.push(JSON.parse(String(init.body)) as Record<string, unknown>);
    return Response.json({ id: "m", type: "message", role: "assistant", model: "claude-sonnet-5-5", stop_reason: o.stop ?? "tool_use", stop_sequence: null, usage: { input_tokens: 2500, output_tokens: 900 },
      content: [{ type: "tool_use", id: "t", name: "give_feedback", input: o.tool ?? { marks: {}, good: [], improve: [] } }] });
  }) as unknown as typeof fetch;
  const call = async (path: string, body: BodyInit, type: string, cookie = "") => {
    const work: Promise<unknown>[] = [];
    const res = await handleApi(new Request(ORIGIN + path, { method: "POST", headers: { origin: ORIGIN, cookie, "content-type": type }, body }), env, NOW, f, (w) => work.push(w));
    await Promise.all(work);
    return res;
  };
  const cookie = (await call("/api/pair", JSON.stringify({ deviceId: newId(), name: "PC", passphrase: "pass" }), "application/json")).headers.get("set-cookie")!.split(";")[0]!;
  const hear = (type = "audio/webm;codecs=opus", body: BodyInit = new Uint8Array([1, 2, 3]), seconds = "?seconds=300") => call(`/api/speaking/transcript${seconds}`, body, type, cookie);
  const judge = (body: unknown) => call("/api/speaking/feedback", JSON.stringify(body), "application/json", cookie);
  return { env, call, hear, judge, heard, read };
}

describe("turning a talk into text (D-092)", () => {
  it("is for paired devices, asks for the fillers to be kept, and returns only spoken words", async () => {
    const { call, hear, heard } = await setup();
    expect((await call("/api/speaking/transcript", new Uint8Array([1]), "audio/webm")).status).toBe(401);
    const res = await hear();
    expect(await res.json()).toEqual({ words: [["So,", 0.1, 0.3], ["um,", 0.4, 0.6], ["maps.", 1, 1.4]] });
    expect(heard).toHaveLength(1);
    expect(Object.fromEntries([...heard[0]!].filter(([k]) => k !== "file"))).toEqual({ model_id: "scribe_v2", language_code: "en", no_verbatim: "false", tag_audio_events: "false", timestamps_granularity: "word" });
    expect((heard[0]!.get("file") as File).size).toBe(3);
  });

  it("takes an iPhone's recording, and nothing that isn't one", async () => {
    const { hear, heard } = await setup();
    expect((await hear("audio/mp4")).status).toBe(200);
    expect((await hear("text/html")).status).toBe(400);
    expect((await hear("audio/mp4", new Uint8Array())).status).toBe(400);
    expect(heard).toHaveLength(1);
  });

  it("keeps credits back for Nexus's voice", async () => {
    expect(mostCredits(300)).toBe(1650);
    const used = 40_000 - KEEP_FOR_VOICE - mostCredits(300);
    const enough = await setup({ used });
    expect((await enough.hear()).status).toBe(200);
    // Without a length it could be a ten-minute talk.
    expect((await enough.hear(undefined, undefined, "")).status).toBe(402);
    const low = await setup({ used: used + 1 });
    const res = await low.hear();
    expect(res.status).toBe(402);
    expect(await res.text()).toContain("kept for Nexus");
    expect(low.heard).toEqual([]);
  });

  it("explains a key that isn't allowed, and a missing one", async () => {
    const res = await (await setup({ refuse: { status: 401, code: "missing_permissions" } })).hear();
    const text = await res.text();
    expect(res.status).toBe(503);
    expect(text).toContain("Speech to Text");
    expect(text).not.toContain("private detail");
    expect((await (await setup({ keys: false })).hear()).status).toBe(503);
  });
});

describe("judging a talk", () => {
  const ask = { title: "Maps", goal: "End on a planned line.", lines: [{ at: 0, text: "I got my first map when I was six." }] };
  it("sends the title, words and last goal, and counts the cost against the cap", async () => {
    const tool = { marks: { opening: "strong" }, good: [], improve: [] };
    const { env, judge, read } = await setup({ tool });
    const res = await judge(ask);
    expect(await res.json()).toMatchObject({ feedback: tool, costPence: 2, capPence: 200 });
    expect(read[0]!.messages).toEqual([{ role: "user", content: "Title: Maps\nWorking on since last time: End on a planned line.\n\nTranscript:\nI got my first map when I was six." }]);
    expect(await env.DB.prepare("SELECT requests FROM nexus_spend").first()).toEqual({ requests: 1 });
  });
  it("refuses a bad transcript, and never passes on half an answer", async () => {
    const { judge, read } = await setup();
    expect((await judge({ ...ask, lines: [] })).status).toBe(400);
    expect(read).toEqual([]);
    expect((await (await setup({ stop: "max_tokens" })).judge(ask)).status).toBe(502);
  });
});
