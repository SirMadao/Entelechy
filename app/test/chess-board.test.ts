import { expect, test } from "vitest";
import { describeBoard, positionOf, seenFromBlack } from "../../shared/src/chess-board";
import { ROADMAPS } from "../src/roadmaps";

const at = (fen: string) => `https://lichess.org/analysis/standard/${fen}`;
const LUCENA = at("1K1k4/1P6/8/8/8/8/r7/2R5_w_-_-_0_1");

test("a position is read from the link", () => {
  expect(positionOf(LUCENA)!.pieces).toEqual([
    { man: "K", white: true, file: 1, rank: 7 }, { man: "K", white: false, file: 3, rank: 7 }, { man: "P", white: true, file: 1, rank: 6 },
    { man: "R", white: false, file: 0, rank: 1 }, { man: "R", white: true, file: 2, rank: 0 },
  ]);
  expect(describeBoard(positionOf(LUCENA)!)).toBe("White to move. White: king b8, pawn b7, rook c1. Black: king d8, rook a2.");
  expect(positionOf(at("8/8/8/P3k3/8/8/8/7K_b_-_-_0_1"))!.turn).toBe("black");
  expect(positionOf(LUCENA)!.fen).toBe("1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1");
  expect(positionOf(LUCENA + "?color=black")!.from).toBe("black");
  expect(positionOf(LUCENA.replace("standard/", "").replaceAll("_", "%20"))!.pieces).toHaveLength(5);
});

test("anything that isn't a whole position draws nothing", () => {
  for (const url of ["https://lichess.org/analysis", at("8/8/8_w"), at("9/8/8/8/8/8/8/8_w"), at("x7/8/8/8/8/8/8/8_w"), at("8/8/8/8/8/8/8/8_z"), at("%"), "https://example.com/analysis/standard/8/8/8/8/8/8/8/8_w", "https://lichess.org/training/fork"]) expect(positionOf(url), url).toBeNull();
});

test("a page about playing Black says so in its first word", () => {
  expect(seenFromBlack("Black against 1.e4.")).toBe(true);
  expect(seenFromBlack("White. 1.d4, not Black")).toBe(false);
});

test("every position linked from the chess roadmap has two kings", async () => {
  const { PAGES } = await ROADMAPS.chess!.load();
  const urls = PAGES.flatMap((p) => [...p.text.matchAll(/https:\/\/lichess\.org\/analysis\/standard\/[^)\s]+/g)].map((m) => m[0]));
  expect(urls.length).toBeGreaterThan(20);
  for (const url of urls) expect(positionOf(url)?.pieces.filter((x) => x.man === "K").map((x) => x.white).sort(), url).toEqual([false, true]);
});
