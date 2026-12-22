import { afterEach, describe, expect, it, vi } from "vitest";
import { askStream, sentences } from "../src/nexus/stream";

const DONE = { reply: "Work until six, sir. Then nothing.", tools: [], source: { provider: "Anthropic", model: "m" }, costPence: 1, spentPence: 1, capPence: 200 };
/** Answers with these pieces, split wherever the network might split them. */
const answer = (...pieces: string[]) => vi.stubGlobal("fetch", async () => new Response(new ReadableStream({
  start(c) { for (const p of pieces) c.enqueue(new TextEncoder().encode(p)); c.close(); },
}), { headers: { "content-type": "application/x-ndjson" } }));
afterEach(() => vi.unstubAllGlobals());

describe("Nexus speaks as the reply arrives", () => {
  it("hands over whole sentences, keeping decimals together", () => {
    const got: string[] = [];
    const s = sentences((x) => got.push(x));
    for (const t of ["That is 1.", "5 kg, sir. And", " then?", " Rest"]) s.add(t);
    expect(got).toEqual(["That is 1.5 kg, sir.", "And then?"]);
    s.flush();
    expect(got).toEqual(["That is 1.5 kg, sir.", "And then?", "Rest"]);
  });

  it("speaks the last sentence once the words end, before the answer is complete", async () => {
    const got: string[] = [];
    answer('{"text":"Work until six, sir. Th', 'en nothing."}\n{"textEnd":true}\n', `{"done":${JSON.stringify(DONE)}}\n`);
    expect(await askStream({ said: "x", context: {} }, (s) => got.push(s))).toEqual({ ok: true, data: DONE });
    expect(got).toEqual(["Work until six, sir.", "Then nothing."]);
  });

  it("reports the cap and a dropped connection", async () => {
    answer('{"error":"limit","status":402}\n');
    expect(await askStream({ said: "x", context: {} })).toEqual({ ok: false, status: 402, error: "limit" });
    answer('{"text":"Work"}\n');
    expect(await askStream({ said: "x", context: {} })).toMatchObject({ ok: false, status: 0 });
  });
});
