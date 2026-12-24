import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { londonInstant } from "../../shared/src/chronos";
import { SCREEN_NAMES, findOwn, parseAsk, parseDeed, placeNamed, type Library } from "../../shared/src/nexus";
import { createPaper } from "../src/db/academy";
import { openDb, type EntelechyDb } from "../src/db/db";
import { askNexus } from "../src/nexus/nexus";

/** 14 January 2027 is a Thursday. */
const now = londonInstant("2027-01-14", 15 * 60);
const at = (words: string) => placeNamed(words, now)?.hash ?? null;

describe("opening and closing things (D-097)", () => {
  it.each([
    ["Chronos", "#/chronos"], ["the revision plan", "#/academy?view=overview"], ["my to-do list", "#/chronos?tab=day"], ["past papers", "#/academy?view=papers"],
    ["the sheet in academy", null], ["academy sheet", "#/academy?view=sheet"], ["the further maths sheet", "#/academy?view=sheet&subject=edexcel-9fm0"],
    ["maths", "#/academy?view=overview&subject=aqa-7357"], ["chess", "#/skills?skill=chess"], ["my chess notebook", "#/skills?skill=chess&view=notes"],
    ["the plan for piano", "#/skills?skill=piano&view=plan"], ["step three of the piano plan", "#/skills?skill=piano&view=plan&step=3"], ["Friday", "#/chronos?day=2027-01-15"],
    ["tomorrow's schedule", "#/chronos?day=2027-01-15"], ["the workouts tab", "#/athlete?tab=workouts"], ["Settings, please", "#/device"], ["Spotify", null],
  ])("finds %s", (words, hash) => {
    expect(at(words)).toBe(hash);
  });

  it.each([
    ["Open Chronos", { ask: "open", words: "chronos", sure: true }], ["can you open up my to-do list please", { ask: "open", words: "my to-do list", sure: true }],
    ["take me to Athena", { ask: "open", words: "athena", sure: false }], ["close it", { ask: "close", words: null }], ["close", { ask: "close", words: null }],
    ["close the revision plan", { ask: "close", words: "revision plan" }], ["close everything", { ask: "home" }], ["go back", { ask: "back" }], ["open nexus", { ask: "nexus" }],
    ["start my morning stretch", { ask: "launch", what: "morning" }], ["start night stretches", { ask: "launch", what: "night" }], ["begin my evening stretch routine", { ask: "launch", what: "night" }],
    ["start stretching", { ask: "launch", what: "night" }], ["start my workout", { ask: "launch", what: "workout" }], ["let's do today's workout", { ask: "launch", what: "workout" }],
    // Not for opening anything.
    ["close Nexus", null], ["start maths for 40 minutes", null], ["what's next", null], ["did my morning stretch", null], ["I'm going to sleep", null], ["add open the parcel to my list", null], ["start a 20 minute workout timer", null],
  ])("reads %s", (said, ask) => {
    expect(parseAsk(said, now)).toEqual(ask);
  });

  it.each([
    ["start a sanctuary timer", undefined, null], ["start the sanctuary timer for 25 minutes", 25, null], ["start sanctuary", undefined, null], ["set a sanctuary timer for an hour of further maths", 60, "Edexcel Further Maths"],
    ["get a timer going for maths", undefined, "AQA Maths"], ["put a 30 minute timer on", 30, null], ["start a sanctuary session on computer science", undefined, "OCR Computer Science"],
  ])("starts the timer from %s", (said, minutes, subject) => {
    expect(parseDeed(said, now, [])).toMatchObject({ ask: "timer.start", minutes, subject });
  });

  const lib: Library = {
    books: [{ id: "b1", name: "Meditations" }, { id: "b2", name: "The Republic" }], notes: [{ id: "n1", name: "Meditations, book two" }],
    papers: [{ id: "p1", name: "Maths P1 · June 2023" }, { id: "p2", name: "Further Maths CP1 · June 2023" }, { id: "p3", name: "Maths P1 · June 2022" }],
    pages: [{ id: "g1", name: "Sicilian Defence", skill: "chess" }], sections: [{ id: "s1", name: "Openings", skill: "chess" }], projects: [{ id: "j1", name: "Traffic lights" }], talks: [],
  };
  it.each([
    ["Meditations", ["#/athena?book=b1"]], ["my notes on Meditations", ["#/athena?note=n1"]], ["The Republic book", ["#/athena?book=b2"]], ["maths paper one June 2023", ["#/academy?view=papers&paper=p1"]],
    ["core pure 1 June 2023", ["#/academy?view=papers&paper=p2"]], ["the maths paper 1", ["#/academy?view=papers&paper=p1", "#/academy?view=papers&paper=p3"]],
    ["Sicilian", ["#/skills?skill=chess&view=notes&page=g1"]], ["openings", ["#/skills?skill=chess&view=notes&section=s1"]], ["the traffic lights project", ["#/skills?skill=electronics&project=j1"]], ["Spotify", []],
  ])("finds Dan's own %s", (words, hashes) => {
    expect(findOwn(words, lib).map((p) => p.hash)).toEqual(hashes);
  });
});

describe("a conversation about where to go", () => {
  let db: EntelechyDb;
  const sent = vi.fn(async () => Response.json({ events: [] }));
  beforeEach(() => { db = openDb("places"); sent.mockClear(); vi.stubGlobal("fetch", sent); });
  afterEach(async () => { vi.unstubAllGlobals(); await db.delete(); });

  it("asks which paper, takes the answer, and never sends any of it to the AI", async () => {
    const parts = [{ label: "1", marks: 5, topics: ["B3"] }];
    const old = await createPaper(db, { subject: "aqa-7357", component: "P1", series: "June 2022", parts });
    await createPaper(db, { subject: "aqa-7357", component: "P1", series: "June 2023", parts });
    const asked = await askNexus(db, "open maths paper 1", now);
    expect(asked.reply).toMatch(/^Which one, sir: /);
    expect((await askNexus(db, "the 2022 one", now + 5000)).move).toMatchObject({ go: "open", place: { hash: `#/academy?view=papers&paper=${old}` } });
    expect((await askNexus(db, "open Spotify", now + 10_000)).reply).toBe("I can't find that in Entelechy, sir.");
    expect((await askNexus(db, "start my morning stretch", now + 15_000)).move).toMatchObject({ place: { hash: "#/athlete?start=morning" } });
    expect((await askNexus(db, "start my workout", now + 20_000)).move).toMatchObject({ place: { hash: "#/athlete?start=today" } });
    // The Windows helper hears these too, and switches Vivaldi itself.
    for (const said of ["open my reading workspace", "close the workspace"]) expect(await askNexus(db, said, now + 22_000)).toMatchObject({ elsewhere: true, end: true });
    // No screen of Entelechy's own is ever taken for one.
    for (const said of ["open Nexus", "open its module", ...SCREEN_NAMES.flatMap((n) => [`open ${n}`, `close ${n}`, `go to ${n}`])]) expect(parseAsk(said, now)?.ask, said).not.toBe("workspace");
    expect((await askNexus(db, "close Nexus", now + 25_000)).end).toBe(true);
    expect(sent).not.toHaveBeenCalled();
  });

  it("knows every screen the AI is told about", () => {
    for (const name of SCREEN_NAMES) expect(placeNamed(name, now)?.name, name).toBe(name);
  });
  it("opens a screen the AI names, when Dan's own words were too loose for the device", async () => {
    const tools = [{ name: "open_screen", input: { do: "open", name: "Revision sheet" } }];
    const data = { reply: "", tools, source: { provider: "Anthropic", model: "m" }, costPence: 1, spentPence: 1, capPence: 200 };
    sent.mockImplementation(async () => new Response(`${JSON.stringify({ done: data })}\n`, { headers: { "content-type": "application/x-ndjson" } }));
    const ask = () => askNexus(db, "I'd quite like a look at that thing with all my topics in", now);
    expect(await ask()).toMatchObject({ reply: "Revision sheet, sir.", actions: [], problems: [], source: { where: "sent" }, move: { go: "open", place: { hash: "#/academy?view=sheet" } } });
    tools[0]!.input.name = "Spotify";
    expect(await ask()).toMatchObject({ reply: "I can't find that in Entelechy, sir." });
  });
});
