import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SheetEdit, TableRow } from "../../shared/src/academy/sheet-sync";
import { londonInstant } from "../../shared/src/chronos";
import { parseAcademy } from "../../shared/src/nexus";
import { createPaper, loadMarks } from "../src/db/academy";
import { openDb, type EntelechyDb } from "../src/db/db";
import { askNexus } from "../src/nexus/nexus";

const now = londonInstant("2027-01-14", 15 * 60);
describe("Academy by voice (D-098)", () => {
  const sheet = (topic: string, change: object, subject: string | null = null) => ({ ask: "sheet", topic, subject, sure: true, change });
  it.each([
    ["rate integration by parts a four", sheet("integration by parts", { to: "difficulty", level: 4 })],
    ["set the difficulty of vectors to 2", sheet("vectors", { to: "difficulty", level: 2 })],
    ["make vectors in further maths difficulty 5", sheet("vectors", { to: "difficulty", level: 5 }, "edexcel-9fm0")],
    ["mark binary trees as needs more work", sheet("binary trees", { to: "difficulty", level: 3 })],
    ["Add a note to integration by parts saying Remember LIATE, twice.", sheet("integration by parts", { to: "note", text: "Remember LIATE, twice" })],
    ["put Check the signs in the notes for vectors in maths", sheet("vectors", { to: "note", text: "Check the signs" }, "aqa-7357")],
    ["tick off vectors on the sheet", sheet("vectors", { to: "reviewed", on: "2027-01-14" })],
    ["I revised vectors yesterday in the sheet", sheet("vectors", { to: "reviewed", on: "2027-01-13" })],
  ])("%s", (said, ask) => expect(parseAcademy(said, now)).toEqual(ask));

  const sit = (subject: string, component: string | null, series: string | null, more = {}) => ({ ask: "sit", subject, component, series, condition: "timed", on: "2027-01-14", total: null, ...more });
  it.each([
    ["log a past paper, maths paper one June 2023", sit("aqa-7357", "P1", "June 2023")],
    ["I did the 2022 maths paper 2 untimed", sit("aqa-7357", "P2", "June 2022", { condition: "untimed" })],
    ["I just did core pure 1 June 2024 and got 58 out of 75", sit("edexcel-9fm0", "CP1", "June 2024", { total: 58 })],
    ["add further maths paper 3 2023", sit("edexcel-9fm0", "FM1", "June 2023")],
    ["log computer science paper 2 from June 2023 yesterday with help", sit("ocr-h446", "P2", "June 2023", { condition: "help", on: "2027-01-13" })],
    ["log a maths past paper", sit("aqa-7357", null, null)],
  ])("%s", (said, ask) => expect(parseAcademy(said, now)).toEqual(ask));

  it.each([
    ["question one 4 marks", false, [["1", 4]]], ["question 3a 4, 3b 2 out of 5 and skip question 4", false, [["3a", 4], ["3b", 2], ["4", "skip"]]],
    ["question 5 full marks", false, [["5", "full"]]], ["six b two", true, [["6b", 2]]], ["7 zero", true, [["7", 0]]], ["question 2 b ii 3 marks", false, [["2bii", 3]]],
  ] as const)("%s", (said, going, marks) => expect(parseAcademy(said, now, going)).toEqual({ ask: "marks", marks: marks.map(([label, mark]) => ({ label, mark })) }));

  it.each(["revised integration", "start a past paper for 90 minutes", "log 20 push-ups", "log 3 sets of 15 push-ups", "add milk to my list", "put maths at 4", "what's my next exam", "add maths paper to my to-do list", "did my morning stretch", "six b two", "plan maths paper 1 at 5pm"])
  ("leaves alone: %s", (said) => expect(parseAcademy(said, now)).toBeNull());
});

describe("changing Academy in a conversation", () => {
  let db: EntelechyDb, rows: TableRow[], refused = false;
  const row = (key: string, title: string, more: Partial<TableRow> = {}): TableRow => ({ key, subject: "aqa-7357", section: "", ref: key, title, date: null, count: 0, difficulty: null, notes: "", ...more });
  const ai = vi.fn();
  let at = now;
  const say = async (said: string) => askNexus(db, said, (at += 5000));
  beforeEach(() => {
    db = openDb("academy-voice");
    at += 10 * 60_000;
    refused = false;
    ai.mockClear();
    rows = [row("H5", "Integration by parts", { notes: "LIATE" }), row("J1", "Vectors in two dimensions"), row("6", "Vectors", { subject: "edexcel-9fm0" })];
    vi.stubGlobal("window", new EventTarget());
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url.includes("command")) ai(url);
      if (refused) return Response.json({ error: "Not connected" }, { status: 400 });
      if (url.endsWith("/edit")) {
        const e = JSON.parse(String(init!.body)) as SheetEdit;
        rows = rows.map((r) => (r.key === e.key ? { ...r, ...e.change } : r));
      }
      return Response.json({ rows, url: "", ticked: 0, removed: 0 });
    });
  });
  afterEach(async () => { vi.unstubAllGlobals(); await db.delete(); });

  it("edits the Sheet, asks which topic, and takes a change back", async () => {
    expect((await say("rate integration by parts a four")).reply).toBe("Integration by parts, difficulty 4, sir.");
    expect((await say("add a note to integration by parts saying Check the signs")).reply).toBe("Noted on Integration by parts, sir.");
    expect(rows[0]).toMatchObject({ difficulty: 4, notes: "LIATE; Check the signs" });
    expect((await say("undo that")).reply).toBe("The Sheet is back as it was, sir.");
    expect(rows[0]!.notes).toBe("LIATE");
    expect((await say("set the difficulty of dimensions to 2")).reply).toBe("Vectors in two dimensions, difficulty 2, sir.");
    expect((await say("tick off vectors in the sheet")).reply).toBe("Vectors, reviewed, sir.");
    expect(rows[2]).toMatchObject({ date: "2027-01-14", count: 1 });
    expect((await say("rate juggling a 3")).reply).toBe("I can't find that topic in your Sheet, sir.");
    refused = true;
    expect((await say("rate vectors a 3")).reply).toMatch(/^I can't reach your Google Sheet/);
    expect(ai).not.toHaveBeenCalled();
  });

  it("logs a past paper and marks it question by question", async () => {
    await createPaper(db, { subject: "aqa-7357", component: "P1", series: "June 2023", parts: [{ label: "1", marks: 4, topics: ["B3"] }, { label: "2a", marks: 5, topics: ["H5"] }, { label: "2b", marks: 3, topics: ["H5"] }] });
    const logged = await say("I just did maths paper 1 June 2023");
    expect(logged.reply).toBe("AQA Maths P1, June 2023 is logged as timed, sir. Tell me your marks, starting with question 1.");
    expect(logged.move).toMatchObject({ go: "open" });
    expect((await say("question one full marks")).reply).toBe("Got it, sir. 4 out of 4, 2 to go.");
    expect((await say("two a six")).reply).toBe("Question 2a is only out of 5, sir.");
    expect((await say("question 2 3 marks")).reply).toBe("Question 2 has parts, sir: 2a, 2b.");
    expect((await say("two a three and two b one")).reply).toBe("That's the whole paper, sir: 8 out of 12.");
    const [a] = (await loadMarks(db)).attempts;
    expect(a).toMatchObject({ condition: "timed", satOn: "2027-01-14", marks: { "1": 4, "2a": 3, "2b": 1 } });
    expect((await say("log a maths past paper")).reply).toBe("Do you mean AQA Maths P1, June 2023, sir?");
    await say("no");
    expect((await loadMarks(db)).attempts).toHaveLength(1);
    expect((await say("log core pure 1 June 2024")).move).toMatchObject({ place: { hash: "#/academy?view=map&subject=edexcel-9fm0&component=CP1&series=June+2024" } });
    expect(ai).not.toHaveBeenCalled();
  });
});
