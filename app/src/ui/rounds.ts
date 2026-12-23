import { liveQuery } from "dexie";
import { plannedEnd } from "../../../shared/src/timer";
import type { Activity, BlockView } from "../../../shared/src/chronos";
import { loadSessions, openSession, finishSession, setSubject, startSession, type SessionView } from "../db/timer";
import { getMeta, setMeta } from "../db/write";
import { db, sync } from "../state";

export const ROUND = "sanctuary.round";
/** The timer length Dan last chose, in minutes; null counts up. */
export const PLAN = "sanctuary.plannedMin";
export type Round = { id: string; activityId: string; restUntil?: number; subject?: string | null | undefined };

/** Minutes in a Pomodoro round and its break. */
export const ROUND_MIN = 25;
export const BREAK_MIN = 5;

/** Starts the timer on a planned block, for the minutes it has left. The timer length Dan chose in Sanctuary stays as it was. */
export async function startBlock(block: Pick<BlockView, "activityId" | "subject" | "end">, act: Activity, now = Date.now()): Promise<void> {
  await db.transaction("rw", db.records, db.meta, db.outbox, async () => {
    // A subject is stored on the session, not as its activity (D-089).
    const id = await startSession(db, { now, plannedMin: minutesLeft(block, now), ...(act.subject ? {} : { activityId: act.id }) });
    const subject = act.subject ?? block.subject;
    if (subject) await setSubject(db, id, subject);
    await setMeta(db, ROUND, null);
  });
}
/** Whole minutes until a block ends, within what the timer takes. */
export const minutesLeft = (block: Pick<BlockView, "end">, now: number) => Math.min(600, Math.max(1, Math.ceil((block.end - now) / 60_000)));

/** When the round ends. A round can't be past its length: it finishes by itself. */
export function deadline(session: SessionView) {
  return plannedEnd(session.events, ROUND_MIN) ?? session.events[session.events.length - 1]!.at;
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
          await setMeta(db, ROUND, { ...round, restUntil: end + BREAK_MIN * 60000 });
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
