import { describeBoard, type Man, type Position } from "../../../shared/src/chess-board";
import "./chessBoard.css";

/** Entelechy's own pieces, each one path in a 100 by 100 square: body, base, then any marks. */
const BASE = "M24 88V80L31 73H69L76 80V88Z";
const PIECES: Record<Man, string> = {
  P: `M50 24a13 13 0 0 1 8 23h5v6h-5l7 20H35l7-20h-5v-6h5a13 13 0 0 1 8-23Z${BASE}`,
  R: `M27 20h11v8h7v-8h10v8h7v-8h11v18l-8 7v23l3 5H32l3-5V45l-8-7Z${BASE}M36 47h28`,
  N: `M33 73C33 59 49 56 49 45L36 53 24 47C27 34 35 25 47 21L49 11 58 20C76 28 76 53 67 73Z${BASE}M45 32v.1`,
  B: `M50 9a5 5 0 0 1 4 8C69 31 70 47 58 55h5v6h-4l6 12H35l6-12h-4v-6h5C30 47 31 31 46 17a5 5 0 0 1 4-8Z${BASE}M50 28v14M43 35h14`,
  Q: `M22 24 36 47 38 17 50 44 62 17 64 47 78 24 68 73H32Z${BASE}M35 62h30`,
  K: `M46 8h8v6h6v7h-6v9C64 25 78 32 75 47L67 73H33L25 47C22 32 36 25 46 30v-9h-6v-7h6Z${BASE}M36 62h28`,
};
const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7];
const LIGHT = EIGHT.flatMap((r) => EIGHT.filter((f) => (f + r) % 2 === 0).map((f) => `M${f * 100} ${r * 100}h100v100h-100Z`)).join("");

function svg(name: string, attributes: Record<string, string | number>, text?: string): SVGElement {
  const el = document.createElementNS("http://www.w3.org/2000/svg", name);
  for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, String(value));
  if (text !== undefined) el.textContent = text;
  return el;
}

export interface BoardOptions { /** Opens when the board is pressed. */ url?: string; /** Seen from Black's side, unless the link says otherwise. */ black?: boolean }

/** One board with its caption. The board is square, and the caption under it is one line of about 40px. */
export function boardElement(position: Position, caption: string, { url, black = false }: BoardOptions = {}): HTMLElement {
  const flip = position.from ? position.from === "black" : black;
  const x = (file: number) => (flip ? 7 - file : file) * 100, y = (rank: number) => (flip ? rank : 7 - rank) * 100;
  const board = svg("svg", { viewBox: "0 0 800 800", role: "img", "aria-label": `${caption}. ${describeBoard(position)}` });
  board.append(svg("rect", { class: "board-dark", width: 800, height: 800 }), svg("path", { class: "board-light", d: LIGHT }));
  for (const i of EIGHT) board.append(
    svg("text", { class: "board-name", x: x(i) + 94, y: 793, "text-anchor": "end" }, "abcdefgh"[i]),
    svg("text", { class: "board-name", x: 6, y: y(i) + 24 }, String(i + 1)));
  for (const p of position.pieces) board.append(svg("path", { class: p.white ? "man-white" : "man-black", transform: `translate(${x(p.file) - 7} ${y(p.rank) - 8}) scale(1.14)`, d: PIECES[p.man] }));

  const el = document.createElement(url ? "a" : "div");
  el.className = "board";
  if (el instanceof HTMLAnchorElement) { el.href = url!; el.target = "_blank"; el.rel = "noreferrer"; }
  const words = document.createElement("span"), name = document.createElement("span"), turn = document.createElement("small");
  words.className = "board-words";
  name.textContent = caption;
  turn.textContent = `${position.turn === "white" ? "White" : "Black"} to move`;
  words.append(name, turn);
  el.append(board, words);
  return el;
}
