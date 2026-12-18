import { parsePlannedLength } from "../../../shared/src/timer";
import "./TimerLength.css";
import { loadActivities } from "../db/chronos";
import "./ActivityPicker.css";
/**
 * Sanctuary: the focus timer, built to the V1 design (D-049, design/v1/).
 *
 * The session is stored as count-up events (D-031); the dial counts down to
 * the planned length chosen at the start, and carries on as overtime after it.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./Icon";
import { dayKey } from "../../../shared/src/day";
import { finishAtLastSeen, focusByDay, focusMs, needsLongCheck, needsSettling } from "../../../shared/src/timer";
import {
  confirmSession, finishSession, LAST_SEEN, loadSessions, pauseSession, resumeSession, startSession, trimSession, type SessionView,
} from "../db/timer";
import { deviceId, getMeta, setMeta } from "../db/write";
import { db, sync, useNow } from "../state";
import { atTimeOnDayOf, duration, timeOfDay } from "./format";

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
      <svg viewBox="0 0 460 460" fill="none" stroke="var(--line)" aria-hidden="true">
        <circle cx="230" cy="230" r="225" />
        <circle cx="230" cy="230" r="217" strokeWidth="8" stroke="var(--accent)" strokeDasharray="1 9" />
        <circle cx="230" cy="230" r="215" strokeWidth="13" pathLength="60" stroke="var(--accent-bright)" strokeDasharray=".08 4.92" />
        <g stroke="var(--accent)">
          <circle className="dial-light" cx="230" cy="230" r="206" strokeWidth="5" pathLength="100" strokeDasharray="12 1 11 1" />
          <circle className="spin reverse" cx="230" cy="230" r="198" pathLength="100" strokeDasharray="4 2 1 1 9 8" />
          <circle className="spin" cx="230" cy="230" r="190" strokeWidth="3" pathLength="100" strokeDasharray="4 21" />
          <circle cx="230" cy="230" r="180" opacity=".55" />
        </g>
        <circle cx="230" cy="230" r="164" strokeWidth="4" fill="var(--bg)" />
        <circle className="arc" cx="230" cy="230" r="164" pathLength="100" stroke="var(--accent)" strokeWidth="4"
          strokeDasharray={`${pct} 100`} transform="rotate(-90 230 230)" />
        <circle cx="230" cy="230" r="145" strokeWidth="8" stroke="var(--accent)" pathLength="60" strokeDasharray=".05 .95" opacity=".7" />
        {[0, 90, 180, 270].map(angle => (
          <path className="dial-light" key={angle} transform={`rotate(${angle} 230 230)`}
            d="M230 0v31 M223 6h14l-7 10z" fill="var(--accent)" stroke="var(--accent)" strokeWidth="2" />
        ))}
      </svg>
      <div>
        <div className="cap cyan">{label}</div>
        <div className="dial-time" style={{ fontSize: `min(${clock.length > 8 ? 9 : clock.length > 6 ? 11 : 14}cqi, 64px)` }} role="timer" aria-live="off">{clock}</div>
        <div className="mono">{sub}</div>
      </div>
    </div>
  );
}

export function Sanctuary() {
  const [activities, setActivities] = useState<Awaited<ReturnType<typeof loadActivities>>>();
  const [activityId, setActivityId] = useState("");
  const [picking, setPicking] = useState(() => location.hash.includes("pick=1"));
  const ticked = useNow(1000);
  const now = Math.max(ticked, Date.now()); // no stale second straight after a click
  const [me, setMe] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionView[]>([]);
  const [settle, setSettle] = useState<{ session: SessionView; lastSeen: number } | null>(null);
  const [plan, setPlan] = useState<number | null>(50);
  const [lengthText, setLengthText] = useState<string | null>(null);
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
      const list = await loadActivities(db);
      const requested = new URLSearchParams(location.hash.split("?")[1]).get("activity");
      setActivities(list);
      if (list.active.some(a => a.id === requested)) setActivityId(requested ?? "");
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
  const longCheck = finished.find((s) => !s.confirmed && needsLongCheck(s.events, undefined, s.trimEnd));
  const todays = finished.filter((s) => dayKey(s.events[0]!.at) === today).reverse();

  function choosePlan(value: number | null) {
    setLengthText(null);
    setPlan(value);
    void setMeta(db, PLAN, value);
  }

  // The dial.
  const typed = lengthText === null ? plan : parsePlannedLength(lengthText);
  const invalidLength = !open && plan !== null && typed === null;
  const planned = open ? open.plannedMin : typed ?? plan;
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
        <div className="timer-heading">
          <span className="timer-icon"><Icon name="sanctuary" /></span>
          <div>
            <h2 id="focus-title">Focus timer</h2>
            <div className="muted">{planned ? `${planned} minute session` : "Open-ended session"}</div>
          </div>
        </div>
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

      {open ? (
        <strong className="active-activity" data-testid="active-activity">
          {activities?.all.find(a => a.id === open.activityId)?.name ?? "General focus"}
        </strong>
      ) : (
        <div className="activity-picker">
          <button aria-expanded={picking} aria-controls="activity-options" onClick={() => setPicking(!picking)}>
            Activity · {activities?.active.find(a => a.id === activityId)?.name ?? "General focus"} ⌄
          </button>
          <div id="activity-options" hidden={!picking}>
            {[{ id: "", name: "General focus" }, ...(activities?.active ?? [])].map(a =>
              <button key={a.id} aria-pressed={activityId === a.id} onClick={() => {
                setActivityId(a.id);
                setPicking(false);
              }}>{a.name}</button>
            )}
          </div>
        </div>
      )}
      <div className="timer-mode">
        {open ? (
          <span className="cap cyan">{planned ? "Timer" : "Stopwatch"}</span>
        ) : (
          <div className="mode-switch" role="group" aria-label="Focus mode">
            <button aria-pressed={!plan} onClick={() => choosePlan(null)}>
              <Icon name="sanctuary" />Stopwatch
            </button>
            <button aria-pressed={!!plan} onClick={() => choosePlan(plan ?? 50)}>
              <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.7" aria-hidden="true">
                <path d="M4 3h16M4 21h16M6 3v4l12 10v4M18 3v4L6 17v4" />
              </svg>
              Timer
            </button>
            {plan && (
              <select aria-label="Planned length" value={plan} onChange={e => choosePlan(Number(e.target.value))}>
                {!PLAN_OPTIONS.some(m => m === plan) && <option value={plan}>{plan} min</option>}
                {PLAN_OPTIONS.map(m => <option key={m} value={m}>{m} min</option>)}
              </select>
            )}
          </div>
        )}
      </div>

      {!open && plan !== null && <div className="length-entry">
        <label>Custom length
          <input aria-label="Custom length" aria-describedby="length-help" aria-invalid={invalidLength}
            placeholder="45, 1h30 or 1:30" value={lengthText ?? String(plan)}
            onFocus={e => e.currentTarget.select()}
            onChange={e => {
              const value = e.currentTarget.value;
              setLengthText(value);
              const minutes = parsePlannedLength(value);
              if (minutes !== null) {
                setPlan(minutes);
                void setMeta(db, PLAN, minutes);
              }
            }} />
        </label>
        <small id="length-help" className={invalidLength ? "error" : "muted"}>
          {invalidLength ? "Enter 1 to 600 minutes" : "Minutes or hours"} · 45, 1h30 or 1:30
        </small>
      </div>}
      <Dial fraction={fraction} label={open ? (open.state === "paused" ? "Paused" : "In focus") : "Ready"} clock={clock} sub={sub} />

      <div className="row controls">
        {open?.state !== "running" && <button
          className="primary" disabled={invalidLength}
          onClick={() => act((at) => (open ? resumeSession(db, open.id, at) : startSession(db, { now: at, ...(plan ? { plannedMin: plan } : {}), ...(activityId ? { activityId } : {}) })))}
        >
          <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.8" aria-hidden="true">
            <path d="M6 4v16l14-8z" strokeLinejoin="round" />
          </svg>
          {open?.state === "paused" ? "Resume" : "Start"}
        </button>}
        {open?.state === "running" && <button className="primary" onClick={() => act((at) => pauseSession(db, open.id, at))}>
          Pause
        </button>}
        {open && <button onClick={() => act((at) => finishSession(db, open.id, at))}>Finish</button>}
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
