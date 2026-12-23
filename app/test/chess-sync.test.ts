import "fake-indexeddb/auto";
import { beforeEach, describe, expect, test } from "vitest";
import { foldSkills } from "../../shared/src/skills";
import { openDb, type EntelechyDb } from "../src/db/db";
import { readSite, readStates } from "../src/db/chess-sync";
import { addPages, followRename, savePage } from "../src/db/notebook";

let db: EntelechyDb;
let n = 0;
beforeEach(() => { db = openDb(`chess-${++n}`); });
const NOW = Date.UTC(2027, 1, 10, 18);
const read = async () => foldSkills(await db.records.toArray());
const game = (id: number, at: number) => ({ url: `https://www.chess.com/game/live/${id}`, end_time: at / 1000, rated: true, rules: "chess", time_class: "rapid", white: { username: "Made_Up", rating: 800 + id, result: "win" }, black: { username: "Other", rating: 800, result: "resigned" } });

describe("reading games", () => {
  test("the first read goes back three months, and the next brings only what is new", async () => {
    const asked: string[] = [];
    let feb = [game(3, NOW - 5 * 3_600_000)];
    const f = (async (url: string) => {
      asked.push(url);
      if (url.endsWith("archives")) return Response.json({ archives: ["2026/01", "2026/12", "2027/02"].map((m) => `https://api.chess.com/pub/player/made_up/games/${m}`) });
      return Response.json({ games: url.endsWith("2027/02") ? feb : [game(1, Date.UTC(2026, 11, 20))] });
    }) as unknown as typeof fetch;
    expect(await readSite(db, "Chess.com", "Made_Up", NOW, f)).toBe(2);
    expect(asked.map((u) => u.split("/games/")[1])).toEqual(["archives", "2027/02", "2026/12"]);
    asked.length = 0;
    feb = [...feb, game(4, NOW + 3_600_000)];
    expect(await readSite(db, "Chess.com", "Made_Up", NOW + 7_200_000, f)).toBe(1);
    expect(asked.map((u) => u.split("/games/")[1])).toEqual(["archives", "2027/02"]);
    expect((await read()).games.map((g) => g.rating)).toEqual([801, 803, 804]);
  });
  test("a wrong name says so and saves nothing", async () => {
    await expect(readSite(db, "Lichess", "nobody", NOW, (async () => new Response("", { status: 404 })) as unknown as typeof fetch)).rejects.toThrow("Lichess has no player called nobody");
    await expect(readSite(db, "Lichess", "nobody", NOW, (async () => { throw new TypeError("offline"); }) as unknown as typeof fetch)).rejects.toThrow("could not be reached");
    expect(await readStates(db, { chesscom: "", lichess: "nobody" })).toEqual([{ site: "Lichess", user: "nobody", checked: null }]);
    expect(await db.records.count()).toBe(0);
  });
});

test("links follow a renamed page, and added files never replace a page", async () => {
  const id = await savePage(db, { skill: "chess", title: "Pins", text: "", section: null, game: null });
  await savePage(db, { skill: "chess", title: "Tactics", text: "See [[pins]].", section: null, game: null });
  await followRename(db, (await read()).pages, id, "Pins", "Absolute pins");
  expect((await read()).pages.find((p) => p.title === "Tactics")!.text).toBe("See [[Absolute pins]].");
  const out = await addPages(db, "chess", await read(), [{ title: "tactics", section: "", text: "x" }, { title: "Forks", section: "openings", text: "y" }, { title: "Films", section: "Fun", text: "z" }]);
  expect(out).toEqual({ added: 2, skipped: ["tactics"] });
  const after = await read();
  expect(after.sections.filter((x) => x.skill === "chess").at(-1)!.name).toBe("Fun");
  expect(after.pages.find((p) => p.title === "Forks")!.section).toBe(after.sections.find((s) => s.name === "Openings")!.id);
});
