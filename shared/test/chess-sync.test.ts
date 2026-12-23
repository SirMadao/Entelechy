import { describe, expect, test } from "vitest";
import { fromChessCom, fromLichess, gameId, monthsSince, openingFromLink } from "../src/chess-sync";
import { isId } from "../src/ids";
import { newId } from "../src/ids";
import { validateRecord, type EntRecord } from "../src/records";
import { foldSkills } from "../src/skills";

const com = (over: object = {}) => ({
  url: "https://www.chess.com/game/live/1", end_time: 1_796_000_000, rated: true, rules: "chess", time_class: "rapid", eco: "https://www.chess.com/openings/Italian-Game-Two-Knights-Defense-4.Ng5",
  white: { username: "Made_Up", rating: 812, result: "win" }, black: { username: "Someone", rating: 800, result: "resigned" }, ...over,
});
const li = (over: object = {}) => ({
  id: "abcd1234", rated: true, variant: "standard", speed: "blitz", createdAt: 1_796_000_000_000, lastMoveAt: 1_796_000_300_000, status: "mate", winner: "white",
  players: { white: { user: { name: "Other", id: "other" }, rating: 900 }, black: { user: { name: "Made_Up", id: "made_up" }, rating: 850, ratingDiff: -7 } }, opening: { eco: "C50", name: "Italian Game" }, ...over,
});

describe("Chess.com", () => {
  test("a game is read from Dan's side", () => {
    expect(fromChessCom({ games: [com()] }, "made_up")).toMatchObject([{ body: { platform: "Chess.com", control: "Rapid", rating: 812, result: "win", white: true, opponent: "Someone", opening: "Italian Game Two Knights Defense" } }]);
    expect(fromChessCom({ games: [com()] }, "someone")).toMatchObject([{ body: { rating: 800, result: "loss", white: false } }]);
    expect(fromChessCom({ games: [com({ white: { username: "made_up", rating: 1, result: "50move" } })] }, "made_up")[0]!.body.result).toBe("draw");
  });
  test("variants and broken answers are left out, and a casual game has no rating", () => {
    expect(fromChessCom({ games: [com({ rules: "chess960" }), com({ url: "javascript:x" }), null, 3] }, "made_up")).toEqual([]);
    expect(fromChessCom("nope", "made_up")).toEqual([]);
    expect(fromChessCom({ games: [com({ rated: false })] }, "made_up")[0]!.body.rating).toBeNull();
  });
  test("an opening's name without its moves", () => {
    expect(openingFromLink("https://www.chess.com/openings/Kings-Pawn-Opening-1...e5-2.Bc4")).toBe("Kings Pawn Opening");
    expect(openingFromLink(undefined)).toBe("");
  });
});

test("Lichess gives the rating before the game, so the change is added", () => {
  const found = fromLichess(`${JSON.stringify(li())}\n\n${JSON.stringify(li({ variant: "chess960" }))}\n{half a li`, "Made_Up");
  expect(found).toMatchObject([{ key: "https://lichess.org/abcd1234", body: { control: "Blitz", rating: 843, result: "loss", white: false, opponent: "Other", opening: "Italian Game" } }]);
  expect(fromLichess(JSON.stringify(li({ winner: undefined, status: "draw" })), "Made_Up")[0]!.body.result).toBe("draw");
});

test("the months to read run back from now, across a new year", () => {
  expect(monthsSince(Date.UTC(2026, 10, 20), Date.UTC(2027, 1, 1))).toEqual(["2027/02", "2027/01", "2026/12", "2026/11"]);
});

test("the same game read twice is one game, and Dan's tag on it stays", async () => {
  const [found] = fromChessCom({ games: [com()] }, "made_up");
  const ref = await gameId(found!.key);
  expect(isId(ref)).toBe(true);
  expect(await gameId(found!.key)).toBe(ref);
  const T = 1_796_000_000_000;
  const rec = (kind: string, createdAt: number, body: object) => ({ id: newId(createdAt), kind, ref, deviceId: newId(1), createdAt, body }) as unknown as EntRecord;
  const { at: _a, white: _w, opponent: _o, opening: _n, url: _u, ...facts } = found!.body;
  const records = [rec("game.import", T + 10, found!.body), rec("game.set", T + 20, { ...facts, mistake: "Missed forks" }), rec("game.import", T + 30, found!.body)];
  for (const r of records) expect(validateRecord(r)).toMatchObject({ ok: true });
  expect(foldSkills(records).games).toMatchObject([{ id: ref, rating: 812, mistake: "Missed forks", at: found!.body.at, from: { opponent: "Someone" } }]);
  expect(foldSkills([...records, rec("skill.delete", T + 40, {})]).games).toEqual([]);
});
