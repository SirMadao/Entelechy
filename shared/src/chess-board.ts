/**
 * Boards on notebook pages. A link to a position on Lichess's analysis board
 * holds the whole position in its address, so a page draws the board from the
 * link and stores no picture.
 */
export type Man = "K" | "Q" | "R" | "B" | "N" | "P";
export interface Placed { man: Man; white: boolean; /** 0 is the a-file. */ file: number; /** 0 is White's first rank. */ rank: number }
export interface Position { fen: string; pieces: Placed[]; turn: "white" | "black"; /** The side the link asks to sit on, if it does. */ from: "white" | "black" | null }

const ANALYSIS = /^https:\/\/lichess\.org\/analysis\/(?:standard\/)?([^?#]+)(?:\?([^#]*))?/;

/** The position in a Lichess analysis address, or null if there isn't a whole one. */
export function positionOf(url: string): Position | null {
  const m = ANALYSIS.exec(url);
  if (!m) return null;
  let fen: string;
  try { fen = decodeURIComponent(m[1]!); } catch { return null; }
  const [men, turn] = fen.split(/[_ ]/);
  const ranks = men!.split("/");
  if (ranks.length !== 8 || (turn !== undefined && turn !== "w" && turn !== "b")) return null;
  const pieces: Placed[] = [];
  for (const [down, row] of ranks.entries()) {
    let file = 0;
    for (const c of row) {
      if (/[1-8]/.test(c)) { file += Number(c); continue; }
      if (!/[KQRBNP]/i.test(c)) return null;
      pieces.push({ man: c.toUpperCase() as Man, white: c === c.toUpperCase(), file: file++, rank: 7 - down });
    }
    if (file !== 8) return null;
  }
  const side = new URLSearchParams(m[2] ?? "").get("color");
  return { fen: fen.replace(/_/g, " "), pieces, turn: turn === "b" ? "black" : "white", from: side === "white" || side === "black" ? side : null };
}

/** A page that starts with the word Black is about playing Black, so its boards are seen from that side. */
export const seenFromBlack = (text: string): boolean => /^\s*Black\b/.test(text);

const NAMES: Record<Man, string> = { K: "king", Q: "queen", R: "rook", B: "bishop", N: "knight", P: "pawn" };
/** The position in words, for a screen reader. */
export function describeBoard({ pieces, turn }: Position): string {
  const side = (white: boolean) => pieces.filter((p) => p.white === white).map((p) => `${NAMES[p.man]} ${"abcdefgh"[p.file]}${p.rank + 1}`).join(", ");
  return `${turn === "white" ? "White" : "Black"} to move. White: ${side(true)}. Black: ${side(false)}.`;
}
