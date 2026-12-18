import { liveQuery } from "dexie";
import { focusMs } from "../../../shared/src/timer";
import { loadSessions, openSession, finishSession, type SessionView } from "../db/timer";
import { getMeta, setMeta } from "../db/write";
import { db, sync } from "../state";

export const ROUND = "sanctuary.round";
export type Round = { id: string; activityId: string; restUntil?: number };

export function deadline(session: SessionView) {
  const last = session.events[session.events.length - 1]!.at;
  return last + 25 * 60000 - focusMs(session.events, last);
}

// Remain active across module changes. Recheck inside the transaction in case
// another tab finished the round, or the user paused while the tab slept.
export function watchRounds() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const sub = liveQuery(async () => {
    const round = await getMeta<Round | null>(db, ROUND);
    if (!round || round.restUntil) return;
    const session = (await loadSessions(db)).sessions.find(s => s.id === round.id && !s.discarded);
    if (session?.id === round.id && session.state === "running") return deadline(session);
  }).subscribe(end => {
    clearTimeout(timer);
    if (end === undefined) return;
    const finish = async () => {
      try {
        await db.transaction("rw", db.records, db.outbox, db.meta, async () => {
          const round = await getMeta<Round | null>(db, ROUND);
          const session = await openSession(db);
          if (!session || session.id !== round?.id || session.state !== "running" || deadline(session) !== end) return;
          await finishSession(db, session.id, end);
          await setMeta(db, ROUND, { ...round, restUntil: end + 5 * 60000 });
        });
        sync.soon();
      } catch (error) {
        console.error(error);
        window.dispatchEvent(new Event("round-error"));
      }
    };
    if (end <= Date.now()) void finish();
    else timer = setTimeout(finish, end - Date.now());
  });
  return () => { clearTimeout(timer); sub.unsubscribe(); };
}
