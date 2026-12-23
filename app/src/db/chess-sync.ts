/**
 * Reads Dan's new games from Chess.com and Lichess (D-085). The device asks
 * them directly: both allow it from a web page, and only his public username
 * is sent. The rules for reading the answers are in shared/src/chess-sync.ts.
 */
import { FIRST_DAYS, fromChessCom, fromLichess, gameId, MAX_FOUND, monthsSince, type FoundGame, type Site } from "../../../shared/src/chess-sync";
import type { ChessAccountBody } from "../../../shared/src/skills";
import type { EntelechyDb } from "./db";
import { deviceId, getMeta, setMeta, write } from "./write";

const DAY = 86_400_000;
const TIMEOUT_MS = 30_000;
/** Kept on this device: how far each site has been read, and for whom. */
interface Mark { user: string; upTo: number; checked: number }
const markKey = (site: Site) => `chess.read.${site}`;

export interface SiteState { site: Site; user: string; checked: number | null }
export const accountSites = (a: ChessAccountBody): { site: Site; user: string }[] =>
  [{ site: "Chess.com" as const, user: a.chesscom }, { site: "Lichess" as const, user: a.lichess }].filter((s) => s.user);
export async function readStates(db: EntelechyDb, account: ChessAccountBody): Promise<SiteState[]> {
  return Promise.all(accountSites(account).map(async ({ site, user }) => {
    const mark = await getMeta<Mark>(db, markKey(site));
    return { site, user, checked: mark?.user === user ? mark.checked : null };
  }));
}

async function ask(f: typeof fetch, site: Site, user: string, url: string, accept: string): Promise<Response> {
  let res: Response;
  try { res = await f(url, { headers: { accept }, signal: AbortSignal.timeout(TIMEOUT_MS) }); } catch { throw new Error(`${site} could not be reached. Your games are unchanged, and it will try again later.`); }
  if (res.status === 404) throw new Error(`${site} has no player called ${user}. Check the spelling.`);
  if (res.status === 429) throw new Error(`${site} is busy. Try again in a few minutes.`);
  if (!res.ok) throw new Error(`${site} answered with an error (${res.status}). Try again later.`);
  return res;
}

async function games(f: typeof fetch, site: Site, user: string, from: number, now: number): Promise<FoundGame[]> {
  const name = encodeURIComponent(user.toLowerCase());
  if (site === "Lichess") {
    const q = new URLSearchParams({ since: String(from), max: String(MAX_FOUND), moves: "false", tags: "false", opening: "true", perfType: "ultraBullet,bullet,blitz,rapid,classical,correspondence" });
    return fromLichess(await (await ask(f, site, user, `https://lichess.org/api/games/user/${name}?${q}`, "application/x-ndjson")).text(), user);
  }
  const base = `https://api.chess.com/pub/player/${name}`;
  const { archives } = (await (await ask(f, site, user, `${base}/games/archives`, "application/json")).json()) as { archives?: unknown };
  const found: FoundGame[] = [];
  // One month at a time, as Chess.com asks.
  for (const month of monthsSince(from, now)) {
    if (found.length >= MAX_FOUND) break;
    if (!Array.isArray(archives) || !archives.some((a) => String(a).endsWith(`/${month}`))) continue;
    found.push(...fromChessCom(await (await ask(f, site, user, `${base}/games/${month}`, "application/json")).json(), user));
  }
  return found.filter((g) => g.body.at >= from);
}

/** Reads one site's new games and saves the ones not here yet. Returns how many were new. */
export async function readSite(db: EntelechyDb, site: Site, user: string, now = Date.now(), f: typeof fetch = (...a) => fetch(...a)): Promise<number> {
  const mark = await getMeta<Mark>(db, markKey(site));
  // A day over the last read: a site can publish a finished game late, and a long game is dated by its start.
  const from = mark?.user === user ? mark.upTo - DAY : now - FIRST_DAYS * DAY;
  const found = (await games(f, site, user, from, now)).sort((a, b) => b.body.at - a.body.at).slice(0, MAX_FOUND);
  const withIds = await Promise.all(found.map(async (g) => ({ ...g, id: await gameId(g.key) })));
  await deviceId(db);
  return db.transaction("rw", db.records, db.outbox, db.meta, async () => {
    const known = new Set((await db.records.where("kind").equals("game.import").toArray()).map((r) => r.ref));
    const fresh = withIds.filter((g) => !known.has(g.id));
    for (const g of fresh) await write(db, "game.import", g.id, g.body, { now });
    await setMeta(db, markKey(site), { user, checked: now, upTo: Math.max(from, ...found.map((g) => g.body.at)) } satisfies Mark);
    return fresh.length;
  });
}
