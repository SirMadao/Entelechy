/**
 * Does the everyday actions Dan asks for aloud (D-090, shared/src/nexus/deeds.ts):
 * the same writes as a tap in Chronos, Sanctuary or on Cockpit. Each can be
 * taken back with "undo that" for five minutes, where the app allows it.
 */
import { SUBJECT_ACTIVITIES } from "../../../shared/src/chronos";
import { FORGOT_MS, sleeping } from "../../../shared/src/health";
import { count, findTodos, sayTodos, todoListName, type Deed, type NexusPlan } from "../../../shared/src/nexus";
import { focusMs, needsLongCheck } from "../../../shared/src/timer";
import { loadActivities } from "../db/chronos";
import type { EntelechyDb } from "../db/db";
import { deleteSleep, fallAsleep, loadHealth, wakeUp } from "../db/health";
import { discardSession, finishSession, LAST_SEEN, openSession, pauseSession, resumeSession, setSubject, startSession, type SessionView } from "../db/timer";
import { createTodo, deleteTodo, loadTodos, tickTodo } from "../db/todos";
import { getMeta, setMeta } from "../db/write";
import { PLAN, ROUND, ROUND_MIN, type Round } from "../ui/rounds";

const UNDO_MS = 5 * 60_000;
/** How to take back the last action, in memory only. */
let last: { at: number; run: () => Promise<string> } | null = null;
/** Something done elsewhere that "undo that" should take back. */
export const canUndo = (at: number, run: () => Promise<string>) => { last = { at, run }; };

const mins = (ms: number) => { const n = Math.floor(ms / 60_000); return n < 1 ? "under a minute" : `${n < 13 ? count(n) : n} minute${n === 1 ? "" : "s"}`; };
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** What a session is on, as Dan would say it: "Maths", "Past paper, Maths", "Chess". */
async function topic(db: EntelechyDb, s: Pick<SessionView, "activityId" | "subject">): Promise<string | null> {
  const { all } = await loadActivities(db);
  const a = all.find((x) => x.id === s.activityId);
  const subject = SUBJECT_ACTIVITIES.find((x) => x.subject === s.subject)?.name;
  return [a?.subject ? null : a?.name, subject ?? a?.subject].filter(Boolean).join(", ") || null;
}

let seen: ReturnType<typeof setInterval> | undefined;
/** Notes that Dan is still here, as Sanctuary does, so a session begun by voice elsewhere isn't taken for a forgotten one. */
function keepSeen(db: EntelechyDb, id: string) {
  clearInterval(seen);
  seen = setInterval(() => void (async () => {
    if (document.visibilityState !== "visible") return;
    if ((await openSession(db))?.id === id) await setMeta(db, LAST_SEEN, Date.now());
    else clearInterval(seen);
  })().catch(() => undefined), 15_000);
}

/** Does it and says so, or null when the words turn out not to name a to-do. */
export async function doDeed(db: EntelechyDb, deed: Deed, now: number): Promise<NexusPlan | null> {
  const say = (reply: string, undo?: () => Promise<string>, end = false): NexusPlan => {
    if (undo) last = { at: now, run: undo };
    return { actions: [], reply, ...(end ? { end } : {}) };
  };
  switch (deed.ask) {
    case "undo": {
      const undo = last && now - last.at <= UNDO_MS ? last.run : null;
      last = null;
      return say(undo ? await undo() : "There's nothing I can take back, sir.");
    }
    case "todo.add": {
      const list = todoListName(deed.list, deed.on, now);
      const same = (await loadTodos(db)).some((t) => t.doneAt === null && t.list === deed.list && t.on === deed.on && t.title.toLowerCase() === deed.title.toLowerCase());
      if (same) return say(`${deed.title} is already on ${list}, sir.`);
      const id = await createTodo(db, { title: deed.title, list: deed.list, on: deed.on }, now);
      return say(deed.reminder ? `${deed.title} is on ${list}, sir. It won't sound an alarm.` : `${deed.title}, on ${list}, sir.`,
        async () => { await deleteTodo(db, id); return `${deed.title} is off the list, sir.`; });
    }
    case "todo.tick": {
      const { found } = findTodos(deed.title, await loadTodos(db), now);
      if (!found.length) return deed.sure ? say(`I can't find "${deed.title}" on your lists, sir.`) : null;
      if (found.length > 1) return { ...say(`Which one, sir: ${found.slice(0, 3).map((t) => t.title).join(", or ")}?`), which: found.slice(0, 3).map((t) => t.title) };
      const t = found[0]!;
      await tickTodo(db, t.id, true, now);
      return say(`${t.title}, ticked off, sir.`, async () => { await tickTodo(db, t.id, false); return `${t.title} is back on the list, sir.`; });
    }
    case "todo.list": return say(sayTodos(await loadTodos(db), deed.list, deed.on, now));

    case "timer.start": {
      const open = await openSession(db);
      if (open) return say(`${(await topic(db, open)) ?? "A session"} is already ${open.state === "paused" ? "paused" : "running"}, sir. Finish that one first.`);
      const usual = await getMeta<number | null>(db, PLAN);
      const plannedMin = deed.minutes === undefined ? (usual === undefined ? 50 : usual) : deed.minutes;
      const activityId = deed.activity?.id ?? "";
      const id = await db.transaction("rw", db.records, db.meta, db.outbox, async () => {
        const made = await startSession(db, { now, ...(plannedMin ? { plannedMin } : {}), ...(activityId ? { activityId } : {}) });
        if (deed.subject) await setSubject(db, made, deed.subject);
        await setMeta(db, ROUND, deed.pomodoro ? { id: made, activityId, subject: deed.subject } satisfies Round : null);
        await setMeta(db, LAST_SEEN, now);
        return made;
      });
      keepSeen(db, id);
      const on = await topic(db, { activityId: activityId || null, subject: deed.subject });
      const what = `${on ?? "Focus"}${deed.pomodoro ? `, a ${ROUND_MIN} minute round` : plannedMin ? `, ${plannedMin} minutes` : ", counting up"}`;
      return say(`${what}, starting now, sir.`, async () => {
        await db.transaction("rw", db.records, db.meta, db.outbox, async () => { await discardSession(db, id); await setMeta(db, ROUND, null); });
        return "The session is scrapped, sir.";
      }, true);
    }
    case "timer.pause":
    case "timer.resume":
    case "timer.stop":
    case "timer.left": {
      const open = await openSession(db);
      if (!open) return say("Nothing is running on this device, sir.");
      const on = await topic(db, open);
      const done = focusMs(open.events, now);
      if (deed.ask === "timer.left") {
        const left = open.plannedMin ? open.plannedMin * 60_000 - done : null;
        const state = open.state === "paused" ? ", and paused" : "";
        if (left === null) return say(`${capital(mins(done))}${on ? ` of ${on}` : ""} so far${state}, sir.`);
        return say(left > 0 ? `${capital(mins(Math.ceil(left / 60_000) * 60_000))} left${on ? ` of ${on}` : ""}${state}, sir.` : `The time is up${state}, sir. You're ${mins(-left)} over.`);
      }
      if (deed.ask === "timer.pause") {
        if (open.state === "paused") return say("It's already paused, sir.");
        await pauseSession(db, open.id, now);
        return say(`Paused, sir. ${capital(mins(done))} so far.`, async () => { await resumeSession(db, open.id); return "Running again, sir."; }, true);
      }
      if (deed.ask === "timer.resume") {
        if (open.state === "running") return say("It's already running, sir.");
        await resumeSession(db, open.id, now);
        await setMeta(db, LAST_SEEN, now);
        keepSeen(db, open.id);
        return say(`Running again${on ? `, on ${on}` : ""}, sir.`, async () => { await pauseSession(db, open.id); return "Paused again, sir."; }, true);
      }
      // A session this long was probably left on: Sanctuary asks when it really ended.
      if (needsLongCheck(open.events, now)) return say("That one has been running for over three hours, sir. Finish it in Sanctuary, where you can say when you stopped.");
      await finishSession(db, open.id, now);
      last = null;
      return say(`${capital(mins(done))}${on ? ` of ${on}` : ""}, done, sir.`);
    }

    case "sleep": {
      if (sleeping(await loadHealth(db))) return say("You're already marked as asleep, sir.", undefined, true);
      await fallAsleep(db, now);
      const id = sleeping(await loadHealth(db))?.id;
      return say("Sleep well, sir.", id ? async () => { await deleteSleep(db, id); return "The sleep button is off again, sir."; } : undefined, true);
    }
    case "wake": {
      const open = sleeping(await loadHealth(db));
      if (!open) return say("The sleep button wasn't on, sir. You can add the night yourself on Cockpit.");
      if (now - open.from > FORGOT_MS) return say("The sleep button has been on too long to trust, sir. Put in your wake time on Cockpit.");
      await wakeUp(db, now);
      last = null;
      return say("Good morning, Daniel. You're marked as awake.");
    }
  }
}
