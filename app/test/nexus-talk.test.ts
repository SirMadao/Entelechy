import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { londonInstant } from "../../shared/src/chronos";
import { another, bare, describeAction, nexusWorld, pickOne, type NexusAction } from "../../shared/src/nexus";
import { openDb, type EntelechyDb } from "../src/db/db";
import { createTodo, loadTodos } from "../src/db/todos";
import { askNexus } from "../src/nexus/nexus";

let day = 14;
let now = 0;
let n = 0;
let db: EntelechyDb;
let sent: { said: string; history?: unknown }[] = [];
let ai = "I can't tell, sir.";
let pending: NexusAction[] = [];

/** Says something the way the screen does, passing on the proposal still waiting. */
async function say(said: string) {
  const a = await askNexus(db, said, (now += 5000), undefined, pending);
  if (a.actions.length) pending = a.actions;
  return a;
}
const reply = async (said: string) => (await say(said)).reply;
const proposed = async (said: string) => (await say(said)).actions.map((a) => describeAction(a, nexusWorld([], now)));

beforeEach(() => {
  // Each test is a new conversation, on its own day: 14 January 2027 is a Thursday.
  now = londonInstant(`2027-01-${day}`, 15 * 60);
  day += 7;
  db = openDb(`talk-${++n}`);
  sent = [];
  pending = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (!String(url).includes("command")) return Response.json({ events: [] });
    sent.push(JSON.parse(String(init?.body)) as { said: string });
    return new Response(`${JSON.stringify({ reply: ai, tools: [], source: { provider: "Anthropic", model: "m" }, costPence: 1, spentPence: 1, capPence: 200 })}`, { headers: { "content-type": "application/json" } });
  });
});
afterEach(async () => { vi.unstubAllGlobals(); await db.delete(); });

describe("Following a conversation on the device (D-094)", () => {
  it("adds more to the list just used", async () => {
    await say("add milk to tomorrow's list");
    expect(await reply("and eggs")).toBe("Eggs, on tomorrow's list, sir.");
    expect(await reply("oh and call Gran too")).toBe("Call Gran, on tomorrow's list, sir.");
    expect((await loadTodos(db)).map((t) => t.title).sort()).toEqual(["Call Gran", "Eggs", "Milk"]);
    expect(await reply("okay so what's on my list")).toBe("Today's list is empty, sir.");
    expect(sent).toEqual([]);
  });

  it("takes only things as things", () => {
    for (const s of ["and what about chess", "and tomorrow", "also that", "eggs", "and stop"]) expect(another(s)).toBeNull();
    expect(another("add bread")).toBe("bread");
    expect(bare("okay, so what's next then?")).toBe("what's next?");
    expect(bare("okay")).toBeNull();
  });

  it("changes the workout still waiting, and says it back", async () => {
    expect((await say("log 3 sets of 15 push-ups")).replaces).toBeUndefined();
    const four = await say("make it four sets");
    expect(four).toMatchObject({ reply: "Four sets of 15 push-ups, ready to confirm, sir.", replaces: true });
    expect(await reply("no, twenty reps")).toBe("Four sets of 20 push-ups, ready to confirm, sir.");
    expect(await reply("at 10 kilos")).toBe("Four sets of 20 push-ups at 10 kilos, ready to confirm, sir.");
    expect(await reply("actually it was yesterday")).toBe("Four sets of 20 push-ups at 10 kilos yesterday, ready to confirm, sir.");
    expect(sent).toEqual([]);
  });

  it("changes the block still waiting", async () => {
    expect(await reply("put revision at half past four tomorrow")).toContain("tomorrow from 4:30 to 5:20");
    expect(await reply("make it 5 p.m.")).toContain("tomorrow from 5 to 5:50");
    expect(await reply("make it an hour and a half")).toContain("from 5 to 6:30");
    expect(await reply("until eight")).toContain("from 5 to 8 pm");
    expect(await reply("move it to saturday")).toContain("on Saturday from 5 to 8 pm");
    expect(sent).toEqual([]);
  });

  it("leaves a change it can't make to the AI, with the conversation", async () => {
    await say("log 3 sets of 15 push-ups");
    await say("make it the wide ones");
    expect(sent.map((s) => s.said)).toEqual(["make it the wide ones"]);
    expect(sent[0]!.history).toEqual([{ said: "log 3 sets of 15 push-ups", reply: "Three sets of 15 push-ups, ready to confirm, sir." }]);
  });

  it("never changes a proposal that is no longer waiting", async () => {
    await say("log 3 sets of 15 push-ups");
    pending = [];
    expect((await say("make it four sets")).replaces).toBeUndefined();
  });

  it("logs a named day in the past, not the next one", async () => {
    expect((await proposed("log 20 push-ups on tuesday"))[0]).toMatch(/Tue \d+ \w+ 12:00$/);
    pending = [];
    expect((await proposed("log forty five second plank"))[0]).toContain("Plank 1 × 45s");
  });

  it("knows which one Dan means", async () => {
    const on = `${new Date(now).toISOString().slice(0, 10)}`;
    await createTodo(db, { title: "Call Sam", list: "day", on }, now);
    await createTodo(db, { title: "Call the dentist", list: "day", on }, now + 1);
    expect(await reply("tick off call")).toBe("Which one, sir: Call Sam, or Call the dentist?");
    expect(await reply("the second one")).toBe("Call the dentist, ticked off, sir.");
    const topics = ["Tick revision: Integration by parts (AQA Maths), today", "Tick revision: Proof (Edexcel Further Maths), today"];
    expect(["maths", "further maths", "the last one", "number two", "chess"].map((s) => pickOne(s, topics))).toEqual([0, 1, 1, 1, null]);
  });

  it("says it again, and never sends a to-do to the AI for it", async () => {
    await say("add milk to my list");
    expect(await reply("sorry, what did you say?")).toBe("Milk, on today's list, sir.");
    await say("tell me something");
    expect(JSON.stringify(sent)).not.toContain("ilk");
  });

  it("ends politely without the AI, unless the AI has just asked something", async () => {
    for (const s of ["no thanks", "that's all, thanks", "great, thanks", "ok", "goodbye"]) expect((await say(s)).end).toBe(true);
    expect(sent).toEqual([]);
    ai = "Shall I plan it for four, sir?";
    await say("when could I fit in some chess");
    await say("yes please");
    expect(sent.map((s) => s.said)).toEqual(["when could I fit in some chess", "yes please"]);
  });
});
