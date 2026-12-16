/**
 * A bare focus timer (foundation step 3): proves storage, the timer rules and
 * sync on both devices before the designed Sanctuary screen exists.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { dayKey } from "../../../shared/src/day";
import { finishAtLastSeen, focusByDay, focusMs, needsLongCheck, needsSettling } from "../../../shared/src/timer";
import {
  confirmSession, finishSession, loadSessions, pauseSession, resumeSession, startSession, trimSession, type SessionView,
} from "../db/timer";
import { deviceId, getMeta, setMeta } from "../db/write";
import { db, sync, useNow } from "../state";
import { atTimeOnDayOf, clock, duration, timeOfDay } from "./format";

const LAST_SEEN = "timer.lastSeen";

export function Timer() {
  const ticked = useNow(1000);
  const now = Math.max(ticked, Date.now()); // no stale second straight after a click
  const [me, setMe] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionView[]>([]);
  const [settle, setSettle] = useState<{ session: SessionView; lastSeen: number } | null>(null);
  const [trimTo, setTrimTo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const checkedOnOpen = useRef(false);

  const refresh = useCallback(async () => {
    setSessions((await loadSessions(db)).sessions);
  }, []);

  // On opening: read when the app was last seen BEFORE anything records "now"
  // (the iPhone test page had exactly this bug), then decide whether to ask.
  useEffect(() => {
    void (async () => {
      const lastSeen = await getMeta<number>(db, LAST_SEEN);
      const mine = await deviceId(db);
      const { sessions: all } = await loadSessions(db);
      if (!checkedOnOpen.current) {
        checkedOnOpen.current = true;
        const open = all.find((s) => s.deviceId === mine && s.state !== "finished" && !s.discarded);
        if (open && lastSeen !== undefined && needsSettling(open.events, lastSeen, Date.now())) setSettle({ session: open, lastSeen });
      }
      setMe(mine);
      setSessions(all);
    })();
  }, []);

  const open = sessions.find((s) => s.deviceId === me && s.state !== "finished" && !s.discarded) ?? null;

  // Record "last seen" while a session is open and the app is visible, and when it is hidden.
  useEffect(() => {
    if (!open || settle) return;
    const mark = () => void setMeta(db, LAST_SEEN, Date.now());
    mark();
    const id = setInterval(() => document.visibilityState === "visible" && mark(), 15_000);
    document.addEventListener("visibilitychange", mark);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", mark);
    };
  }, [open?.id, settle]);

  // Pick up sessions arriving from the other device.
  useEffect(() => sync.subscribe((s) => s.state === "idle" && void refresh()), [refresh]);

  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await refresh();
      sync.soon();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const finished = sessions.filter((s) => s.state === "finished" && !s.discarded);
  const today = dayKey(now);
  const todayFinished = focusByDay(finished).get(today) ?? 0;
  const openFocus = open ? focusMs(open.events, now) : 0;
  const todayTotal = todayFinished + (open && dayKey(open.events[0]!.at) === today ? openFocus : 0);
  const longCheck = finished.find((s) => s.deviceId === me && !s.confirmed && needsLongCheck(s.events, undefined, s.trimEnd));
  const todays = finished.filter((s) => dayKey(s.events[0]!.at) === today).reverse();

  if (settle) {
    const { session, lastSeen } = settle;
    const atLast = finishAtLastSeen(session.events, lastSeen);
    return (
      <section className="panel" aria-labelledby="settle-title">
        <h2 id="settle-title">Unfinished session</h2>
        <p>
          Started {timeOfDay(session.events[0]!.at)}, last seen {timeOfDay(lastSeen)}. Focus up to then:{" "}
          <strong>{duration(focusMs([...session.events, atLast]))}</strong>.
        </p>
        <div className="row">
          <button className="primary" onClick={() => act(async () => { await finishSession(db, session.id, atLast.at); setSettle(null); })}>
            Finish at {timeOfDay(atLast.at)}
          </button>
          <button onClick={() => act(async () => { await finishSession(db, session.id, Date.now()); setSettle(null); })}>Finish now</button>
          <button onClick={() => setSettle(null)}>Keep going</button>
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="panel timer" aria-label="Focus timer">
        <div className="label">{open ? (open.state === "paused" ? "Paused" : "Focus") : "Ready"}</div>
        <div className="digits" role="timer" aria-live="off">{clock(openFocus)}</div>
        <div className="row">
          {!open && <button className="primary" onClick={() => act(() => startSession(db))}>Start</button>}
          {open?.state === "running" && <button onClick={() => act(() => pauseSession(db, open.id))}>Pause</button>}
          {open?.state === "paused" && <button className="primary" onClick={() => act(() => resumeSession(db, open.id))}>Resume</button>}
          {open && <button onClick={() => act(() => finishSession(db, open.id))}>Finish</button>}
        </div>
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      {longCheck && (
        <section className="panel" aria-labelledby="long-title">
          <h2 id="long-title">Over three hours</h2>
          <p>
            {timeOfDay(longCheck.events[0]!.at)} to {timeOfDay(longCheck.events[longCheck.events.length - 1]!.at)}:{" "}
            {duration(focusMs(longCheck.events, undefined, longCheck.trimEnd))} of focus. Keep it all, or say when you stopped?
          </p>
          <div className="row">
            <button className="primary" onClick={() => act(() => confirmSession(db, longCheck.id))}>Keep it all</button>
            <input aria-label="Stopped at (HH:MM)" placeholder="17:30" value={trimTo} onChange={(e) => setTrimTo(e.target.value)} inputMode="numeric" />
            <button
              onClick={() => act(async () => {
                const end = atTimeOnDayOf(longCheck.events[0]!.at, trimTo);
                if (end === null) throw new Error("Type the time as HH:MM");
                await trimSession(db, longCheck.id, end);
                await confirmSession(db, longCheck.id);
                setTrimTo("");
              })}
            >
              Trim
            </button>
          </div>
        </section>
      )}

      <section className="panel" aria-labelledby="today-title">
        <h2 id="today-title">Today: {duration(todayTotal)}</h2>
        {todays.length === 0 ? (
          <p className="muted">No finished sessions yet today.</p>
        ) : (
          <ul className="sessions">
            {todays.map((s) => (
              <li key={s.id}>
                {timeOfDay(s.events[0]!.at)}–{timeOfDay(Math.min(s.events[s.events.length - 1]!.at, s.trimEnd ?? Infinity))}
                <span>{duration(focusMs(s.events, undefined, s.trimEnd))}</span>
                <span className="muted">{s.deviceId === me ? "this device" : "other device"}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
