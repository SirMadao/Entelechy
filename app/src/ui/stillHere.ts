import { useEffect, useRef } from "react";
import { needsSettling } from "../../../shared/src/timer";
import { LAST_SEEN, type SessionView } from "../db/timer";
import { getMeta, setMeta } from "../db/write";
import { db } from "../state";

/**
 * For screens outside Sanctuary that show this device's running session: notes
 * that Dan is still here while it is open. One left running a while ago is
 * settled in Sanctuary first, as from Cockpit.
 */
export function useStillHere(open: SessionView | null | undefined): void {
  const settled = useRef(false);
  useEffect(() => {
    if (!open) return;
    let timer: ReturnType<typeof setInterval> | undefined, live = true;
    const mark = () => void setMeta(db, LAST_SEEN, Date.now());
    void (async () => {
      const lastSeen = await getMeta<number>(db, LAST_SEEN);
      if (!live) return;
      if (!settled.current && lastSeen !== undefined && needsSettling(open.events, lastSeen, Date.now())) { location.hash = "#/sanctuary"; return; }
      settled.current = true;
      mark();
      timer = setInterval(() => document.visibilityState === "visible" && mark(), 15_000);
      document.addEventListener("visibilitychange", mark);
    })();
    return () => { live = false; clearInterval(timer); document.removeEventListener("visibilitychange", mark); };
  }, [open?.id]); // eslint-disable-line react-hooks/exhaustive-deps
}
