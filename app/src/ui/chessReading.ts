import { useCallback, useEffect, useState } from "react";
import type { ChessAccountBody } from "../../../shared/src/skills";
import { accountSites, readSite, readStates, type SiteState } from "../db/chess-sync";
import { db, sync } from "../state";

/** Often enough to see today's games, rarely enough to be polite. */
const EVERY_MS = 30 * 60_000;
export interface ChessReading { sites: SiteState[]; busy: boolean; problems: string[]; /** Games found by the last read, or null before one. */ found: number | null; read: () => void }

// Only one read at a time, however many times the screen is drawn.
let running: Promise<{ problems: string[]; found: number }> | null = null;
async function readAll(account: ChessAccountBody): Promise<{ problems: string[]; found: number }> {
  const problems: string[] = [];
  let found = 0;
  for (const { site, user } of accountSites(account)) {
    try { found += await readSite(db, site, user); } catch (err) { problems.push(err instanceof Error ? err.message : String(err)); }
  }
  if (found) sync.soon();
  return { problems, found };
}

/** Reads new games when Skills opens, if the last read was a while ago, and when Dan asks. */
export function useChessReading(account: ChessAccountBody | undefined): ChessReading {
  const [sites, setSites] = useState<SiteState[]>([]);
  const [busy, setBusy] = useState(false);
  const [last, setLast] = useState<{ problems: string[]; found: number | null }>({ problems: [], found: null });
  const key = account && JSON.stringify([account.chesscom, account.lichess]);
  const read = useCallback(async () => {
    if (!key) return;
    const [chesscom, lichess] = JSON.parse(key) as [string, string];
    setBusy(true);
    // Usernames may have just changed: let the read in progress end, then start this one.
    while (running) await running;
    running = readAll({ chesscom, lichess });
    try { setLast(await running); } finally { running = null; }
    setSites(await readStates(db, { chesscom, lichess }));
    setBusy(false);
  }, [key]);
  useEffect(() => {
    if (!key) return;
    let live = true;
    const [chesscom, lichess] = JSON.parse(key) as [string, string];
    void readStates(db, { chesscom, lichess }).then((states) => {
      if (!live) return;
      setSites(states);
      if (navigator.onLine && states.some((s) => s.checked === null || Date.now() - s.checked > EVERY_MS)) void read();
    });
    return () => { live = false; };
  }, [key, read]);
  return { sites, busy, ...last, read: () => void read() };
}
