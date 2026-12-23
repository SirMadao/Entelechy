/**
 * Reads Dan's own games from Chess.com and Lichess (D-085). Both publish
 * finished games without a sign-in, so only a username is needed. This file
 * turns their answers into records; app/src/db/chess-sync.ts does the asking.
 */
import { dayKey } from "./day";
import type { GameBody, ImportBody } from "./skills";

export type Site = "Chess.com" | "Lichess";
export interface FoundGame { /** The site's own ID for the game. */ key: string; body: ImportBody }

/** How far back the first read goes. After that only new games are read. */
export const FIRST_DAYS = 90;
/** The most games kept from one read, newest first, so a very busy account cannot flood the records. */
export const MAX_FOUND = 300;

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === "object" ? (v as Json) : {});
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max).trim() : "");
const rating = (v: unknown, rated: unknown) => (rated === true && Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 4000 ? (v as number) : null);

const CHESSCOM: Record<string, GameBody["control"]> = { rapid: "Rapid", blitz: "Blitz", bullet: "Bullet", daily: "Daily" };
const LICHESS: Record<string, GameBody["control"]> = { ultraBullet: "Bullet", bullet: "Bullet", blitz: "Blitz", rapid: "Rapid", classical: "Classical", correspondence: "Daily" };
const DRAWS = ["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"];

/** Chess.com names the opening only in its link: ".../openings/Italian-Game-Two-Knights-Defense-4.Ng5" is "Italian Game Two Knights Defense". */
export function openingFromLink(link: unknown): string {
  const last = text(link, 500).split("/openings/")[1];
  if (!last) return "";
  let name = last;
  try { name = decodeURIComponent(last); } catch { /* use it as it came */ }
  return text(name.replace(/[-.]*\d+\..*$/, "").replace(/-/g, " "), 100);
}

/** One month from Chess.com's archive. Variants such as Chess960 are left out: they have ratings of their own. */
export function fromChessCom(answer: unknown, user: string): FoundGame[] {
  const games = obj(answer).games;
  return (Array.isArray(games) ? games : []).flatMap((raw): FoundGame[] => {
    const g = obj(raw), white = obj(g.white), black = obj(g.black);
    const is = (p: Json) => String(p.username).toLowerCase() === user.toLowerCase();
    const me = is(white) ? white : is(black) ? black : null;
    const control = CHESSCOM[String(g.time_class)];
    const url = text(g.url, 300), at = Number(g.end_time) * 1000;
    if (!me || !control || g.rules !== "chess" || !url.startsWith("https://www.chess.com/") || !(at > 0)) return [];
    const result = me.result === "win" ? "win" : DRAWS.includes(String(me.result)) ? "draw" : "loss";
    return [{ key: url, body: {
      on: dayKey(at), at, platform: "Chess.com", control, rating: rating(me.rating, g.rated), result,
      white: me === white, opponent: text((me === white ? black : white).username, 60), opening: openingFromLink(g.eco), url,
    } }];
  });
}

/** Lichess sends one game a line. Its rating is from before the game, with the change beside it. */
export function fromLichess(answer: string, user: string): FoundGame[] {
  return answer.split("\n").flatMap((line): FoundGame[] => {
    let g: Json;
    try { g = obj(JSON.parse(line)); } catch { return []; }
    const players = obj(g.players), white = obj(players.white), black = obj(players.black);
    const name = (p: Json) => obj(p.user);
    const is = (p: Json) => String(name(p).id ?? name(p).name).toLowerCase() === user.toLowerCase();
    const me = is(white) ? white : is(black) ? black : null;
    const control = LICHESS[String(g.speed)];
    const at = Number(g.lastMoveAt ?? g.createdAt);
    if (!me || !control || g.variant !== "standard" || !/^\w{8,12}$/.test(String(g.id)) || !(at > 0) || g.status === "aborted" || g.status === "noStart") return [];
    const other = me === white ? black : white;
    const after = Number.isInteger(me.rating) ? (me.rating as number) + (Number.isInteger(me.ratingDiff) ? (me.ratingDiff as number) : 0) : null;
    const url = `https://lichess.org/${String(g.id)}`;
    return [{ key: url, body: {
      on: dayKey(at), at, platform: "Lichess", control, rating: rating(after, g.rated), result: g.winner === undefined ? "draw" : (g.winner === "white") === (me === white) ? "win" : "loss",
      white: me === white, opponent: text(name(other).name, 60) || (other.aiLevel ? "Computer" : ""), opening: text(obj(g.opening).name, 100), url,
    } }];
  });
}

/** The Chess.com months to read, newest first: the archive is one file a month. */
export function monthsSince(from: number, now: number): string[] {
  const months: string[] = [];
  const d = new Date(now);
  const first = new Date(from).toISOString().slice(0, 7);
  for (let y = d.getUTCFullYear(), m = d.getUTCMonth() + 1; months.length < 13; m === 1 ? (y--, (m = 12)) : m--) {
    const month = `${y}-${String(m).padStart(2, "0")}`;
    if (month < first) break;
    months.push(month.replace("-", "/"));
  }
  return months;
}

/** The same game gets the same ID on every device, so two devices reading it keep one game. */
export async function gameId(key: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key))).slice(0, 16);
  hash[6] = (hash[6]! & 0x0f) | 0x80; // UUID version 8: made from a hash
  hash[8] = (hash[8]! & 0x3f) | 0x80;
  const hex = Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
