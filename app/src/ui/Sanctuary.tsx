/**
 * Sanctuary: the focus timer, built to the V1 design (D-049, design/v1/).
 *
 * The session is stored as count-up events (D-031); the dial counts down to
 * the planned length chosen at the start, and carries on as overtime after it.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { dayKey } from "../../../shared/src/day";
import { finishAtLastSeen, focusByDay, focusMs, needsLongCheck, needsSettling } from "../../../shared/src/timer";
import {
  confirmSession, finishSession, loadSessions, pauseSession, resumeSession, startSession, trimSession, type SessionView,
} from "../db/timer";
import { deviceId, getMeta, setMeta } from "../db/write";
import { db, sync, useNow } from "../state";
import { atTimeOnDayOf, duration, timeOfDay } from "./format";

const LAST_SEEN = "timer.lastSeen";
const PLAN = "sanctuary.plannedMin";
const PLAN_OPTIONS = [25, 50, 90] as const;
/** XP per focused minute (D-023). The full XP ledger arrives with the progression rules (R6a). */
const XP_PER_MIN = 1;

const pad = (n: number) => String(n).padStart(2, "0");
function dialClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  return h > 0 ? `${h}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

function Dial({ fraction, label, clock, sub }: { fraction: number; label: string; clock: string; sub: string }) {
  const pct = Math.max(0, Math.min(1, fraction)) * 100;
  return (
    <div className="dial">
      <svg viewBox="0 0 460 460" fill="none" stroke="#214962" aria-hidden="true">
        <circle cx="230" cy="230" r="224" strokeWidth="2" />
        <circle className="spin" cx="230" cy="230" r="216" stroke="#427e99" strokeWidth="6" strokeDasharray="1.5 6" />
        <circle className="spin reverse" cx="230" cy="230" r="207" stroke="#51deff" strokeWidth="2" strokeDasharray="84 12 8 14 25 182" />
        <circle cx="230" cy="230" r="195" strokeWidth="7" />
        <circle className="arc" cx="230" cy="230" r="195" pathLength="100" stroke="#51deff" strokeLinecap="round" strokeWidth="6"
          strokeDasharray={`${pct} 100`} transform="rotate(-90 230 230)" style={{ filter: "drop-shadow(0 0 5px #51deff99)" }} />
        <circle cx="230" cy="230" r="181" />
        <circle cx="230" cy="230" r="173" strokeDasharray="1 8" />
      </svg>
      <div>
        <div className="cap cyan">{label}</div>
        <div className="holo" role="timer" aria-live="off">{clock}</div>
        <div className="mono">{sub}</div>
      </div>
    </div>
  );
}

export function Sanctuary() {
  const ticked = useNow(1000);
  const now = Math.max(ticked, Date.now()); // no stale second straight after a click
  const [me, setMe] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionView[]>([]);
  const [settle, setSettle] = useState<{ session: SessionView; lastSeen: number } | null>(null);
  const [plan, setPlan] = useState<number | null>(50);
  const [trimTo, setTrimTo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const checkedOnOpen = useRef(false);

  const refresh = useCallback(async () => setSessions((await loadSessions(db)).sessions), []);

  // On opening: read when the app was last seen BEFORE anything records "now"
  // (the iPhone test page had exactly this bug), then decide whether to ask.
  useEffect(() => {
    void (async () => {
      const lastSeen = await getMeta<number>(db, LAST_SEEN);
      const savedPlan = await getMeta<number | null>(db, PLAN);
      const mine = await deviceId(db);
      const { sessions: all } = await loadSessions(db);
      if (!checkedOnOpen.current) {
        checkedOnOpen.current = true;
        const open = all.find((s) => s.deviceId === mine && s.state !== "finished" && !s.discarded);
        if (open && lastSeen !== undefined && needsSettling(open.events, lastSeen, Date.now())) setSettle({ session: open, lastSeen });
      }
      if (savedPlan !== undefined) setPlan(savedPlan);
      setMe(mine);
      setSessions(all);
    })();
  }, []);

  const open = sessions.find((s) => s.deviceId === me && s.state !== "finished" && !s.discarded) ?? null;

  // Record "last seen" while a session is open and visible, and when the app is hidden.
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

  /** Runs a change. `fn` gets the moment of the click, taken before any waiting, so events carry the time Dan pressed. */
  const act = async (fn: (at: number) => Promise<unknown>) => {
    const at = Date.now();
    setError(null);
    try {
      await fn(at);
      await refresh();
      sync.soon();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const finished = sessions.filter((s) => s.state === "finished" && !s.discarded);
  const today = dayKey(now);
  const openFocus = open ? focusMs(open.events, now) : 0;
  const todayTotal = (focusByDay(finished).get(today) ?? 0) + (open && dayKey(open.events[0]!.at) === today ? openFocus : 0);
  const longCheck = finished.find((s) => s.deviceId === me && !s.confirmed && needsLongCheck(s.events, undefined, s.trimEnd));
  const todays = finished.filter((s) => dayKey(s.events[0]!.at) === today).reverse();

  // The dial.
  const planned = open ? open.plannedMin : plan;
  const plannedMs = planned ? planned * 60_000 : null;
  const over = plannedMs !== null && openFocus > plannedMs;
  const clock = plannedMs === null ? dialClock(openFocus) : over ? `+${dialClock(openFocus - plannedMs)}` : dialClock(plannedMs - openFocus);
  const sub = plannedMs === null
    ? open ? "no planned length" : "counts up"
    : `${Math.floor(openFocus / 60_000)} of ${planned} min${over ? " · over" : ""}`;
  const fraction = plannedMs === null ? (open ? 1 : 0) : openFocus / plannedMs;
  const status = !open ? "Ready" : open.state === "paused" ? "Paused" : "Live";

  return (
    <section className="panel focus" aria-labelledby="focus-title">
      <div className="panel-head">
        <h2 id="focus-title">Focus session</h2>
        <span className={`cap cyan${status === "Live" ? " live" : ""}`}>● {status}</span>
      </div>

      {settle && (() => {
        const { session, lastSeen } = settle;
        const atLast = finishAtLastSeen(session.events, lastSeen);
        return (
          <div className="panel prompt" role="dialog" aria-labelledby="settle-title">
            <h2 id="settle-title">Unfinished session</h2>
            <p>
              Started {timeOfDay(session.events[0]!.at)}, last seen {timeOfDay(lastSeen)}. Focus up to then:{" "}
              <strong>{duration(focusMs([...session.events, atLast]))}</strong>.
            </p>
            <div className="row">
              <button className="primary" onClick={() => act(async () => { await finishSession(db, session.id, atLast.at); setSettle(null); })}>
                Finish at {timeOfDay(atLast.at)}
              </button>
              <button onClick={() => act(async (at) => { await finishSession(db, session.id, at); setSettle(null); })}>Finish now</button>
              <button onClick={() => setSettle(null)}>Keep going</button>
            </div>
          </div>
        );
      })()}

      {longCheck && !settle && (
        <div className="panel prompt" role="dialog" aria-labelledby="long-title">
          <h2 id="long-title">Over three hours</h2>
          <p>
            {timeOfDay(longCheck.events[0]!.at)} to {timeOfDay(longCheck.events[longCheck.events.length - 1]!.at)}:{" "}
            {duration(focusMs(longCheck.events, undefined, longCheck.trimEnd))} of focus. Keep it all, or say when you stopped?
          </p>
          <div className="row">
            <button className="primary" onClick={() => act(() => confirmSession(db, longCheck.id))}>Keep it all</button>
            <input aria-label="Stopped at (HH:MM)" placeholder="17:30" value={trimTo} onChange={(e) => setTrimTo(e.target.value)} inputMode="numeric" style={{ width: "7rem" }} />
            <button onClick={() => act(async () => {
              const end = atTimeOnDayOf(longCheck.events[0]!.at, trimTo);
              if (end === null) throw new Error("Type the time as HH:MM");
              await trimSession(db, longCheck.id, end);
              await confirmSession(db, longCheck.id);
              setTrimTo("");
            })}>Trim</button>
          </div>
        </div>
      )}

      {!open && (
        <div className="row plan">
          <label className="cap" htmlFor="plan">Planned length</label>
          <select id="plan" value={plan ?? ""} onChange={(e) => {
            const v = e.target.value ? Number(e.target.value) : null;
            setPlan(v);
            void setMeta(db, PLAN, v);
          }}>
            {PLAN_OPTIONS.map((m) => <option key={m} value={m}>{m} min</option>)}
            <option value="">No plan (count up)</option>
          </select>
        </div>
      )}

      <Dial fraction={fraction} label={open ? (planned ? `${planned} min session` : "Focus") : "Ready"} clock={clock} sub={sub} />

      <div className="row controls">
        <button
          className={open?.state === "running" ? "" : "primary"}
          disabled={open?.state === "running"}
          onClick={() => act((at) => (open ? resumeSession(db, open.id, at) : startSession(db, plan ? { now: at, plannedMin: plan } : { now: at })))}
        >
          {open?.state === "paused" ? "Resume" : "Start"}
        </button>
        <button className={open?.state === "running" ? "primary" : ""} disabled={open?.state !== "running"} onClick={() => open && act((at) => pauseSession(db, open.id, at))}>
          Pause
        </button>
        <button disabled={!open} onClick={() => open && act((at) => finishSession(db, open.id, at))}>Finish</button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="stats">
        <div>
          <div className="cap">Focus today</div>
          <strong className="cyan" data-testid="focus-today">{duration(todayTotal)}</strong>
        </div>
        <div>
          <div className="cap">XP today</div>
          <strong className="gold">+{Math.floor(todayTotal / 60_000) * XP_PER_MIN} XP</strong>
        </div>
      </div>

      {todays.length > 0 && (
        <ul className="sessions" aria-label="Today's sessions">
          {todays.map((s) => (
            <li key={s.id}>
              <span>{timeOfDay(s.events[0]!.at)}–{timeOfDay(Math.min(s.events[s.events.length - 1]!.at, s.trimEnd ?? Infinity))}</span>
              <span>{s.deviceId === me ? "this device" : "other device"}</span>
              <span className="end">{duration(focusMs(s.events, undefined, s.trimEnd))}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
