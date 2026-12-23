import { EmptyState } from "./Shell";
import { InstrumentLayer, ReactorSweep, ServoJaws } from "./ReactorSweep";
import "./Sanctuary.css";
import { liveQuery } from "dexie";
import { PLAN, ROUND, type Round } from "./rounds";
import { ActivityEditor } from "./Chronos";
import { addDays, londonInstant, minuteOfDay, SUBJECT_ACTIVITIES, type Activity, type BlockView } from "../../../shared/src/chronos";
import { createActivity, editActivity, deleteActivity, loadBlocks } from "../db/chronos";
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
import { finishAtLastSeen, creditedSpans, focusMs, needsLongCheck, needsSettling } from "../../../shared/src/timer";
import {
  confirmSession, finishSession, LAST_SEEN, loadSessions, pauseSession, resumeSession, setSubject, startSession, trimSession, type SessionView,
} from "../db/timer";
import { deviceId, getMeta, setMeta } from "../db/write";
import { db, onNewRecords, sync, useNow } from "../state";
import { armAlerts } from "../alerts";
import { TimerAlerts } from "./TimerAlerts";
import { duration, stoppedAt, timeOfDay } from "./format";

/** XP per focused minute (D-023). The full XP ledger arrives with the progression rules (R6a). */
const XP_PER_MIN = 1;

/** "Further Maths": the exam board is not needed here. */
const shortSubject = (s: string) => SUBJECT_ACTIVITIES.find(a => a.subject === s)?.name ?? s;
const pad = (n: number) => String(n).padStart(2, "0");
function dialClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  return `${pad(h)}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

function Dial({ fraction, label, clock, sub }: { fraction: number; label: string; clock: string; sub: string }) {
  const pct = Math.max(0, Math.min(1, fraction)) * 100;
  return (
    <div className="dial">
      {/* No still part shares a radius with a moving one, so all of them are one drawing. */}
      <svg viewBox="0 0 460 460" fill="none" stroke="var(--line)" aria-hidden="true">
        <circle cx="230" cy="230" r="225" />
        {Array.from({length:60},(_,i)=><path key={i} d="M230 5v7" transform={`rotate(${6*i} 230 230)`}
          stroke="var(--accent-bright)" strokeWidth="2" opacity={i < pct*.6 ? 1 : .12}/>)}
        <circle cx="230" cy="230" r="217" strokeWidth="8" stroke="var(--accent)" strokeDasharray="1 9" />
        <circle cx="230" cy="230" r="215" strokeWidth="13" pathLength="60" stroke="var(--accent-bright)" strokeDasharray=".08 4.92" />
        <circle cx="230" cy="230" r="180" stroke="var(--accent)" opacity=".55" />
        <circle cx="230" cy="230" r="164" strokeWidth="4" fill="var(--bg)" />
        <circle className="arc" cx="230" cy="230" r="164" pathLength="100" stroke="var(--accent)" strokeWidth="4"
          strokeDasharray={`${pct} 100`} transform="rotate(-90 230 230)" />
        <circle cx="230" cy="230" r="145" strokeWidth="8" stroke="var(--accent)" pathLength="60" strokeDasharray=".05 .95" opacity=".7" />
      </svg>
      <InstrumentLayer size={460} motion="spin reverse">
        <circle stroke="var(--accent)" cx="230" cy="230" r="198" pathLength="100" strokeDasharray="4 2 1 1 9 8" />
        <circle stroke="var(--accent)" cx="230" cy="230" r="190" strokeWidth="3" pathLength="100" strokeDasharray="4 21" />
      </InstrumentLayer>
      <ServoJaws radius={173} size={460} width={5} />
      <ReactorSweep centre={230} radius={199} />
      {/* The lights breathe while the timer runs, on their own layer so the dial isn't repainted. */}
      <svg className="dial-light" viewBox="0 0 460 460" fill="none" aria-hidden="true">
        <g stroke="var(--accent)">
          <circle cx="230" cy="230" r="206" strokeWidth="5" pathLength="100" strokeDasharray="12 1 11 1" />
          {[0, 90, 180, 270].map(angle => (
            <path key={angle} transform={`rotate(${angle} 230 230)`}
              d="M230 0v31 M223 6h14l-7 10z" fill="var(--accent)" strokeWidth="2" />
          ))}
        </g>
      </svg>
      <div>
        <div className="cap cyan">{label}</div>
        <div className="dial-time" data-format={clock.length > 8 ? "long" : clock.length > 6 ? "hours" : "short"} role="timer" aria-live="off">{clock}</div>
        <div className="mono">{sub}</div>
      </div>
    </div>
  );
}

export function Sanctuary() {
  const [activities, setActivities] = useState<Awaited<ReturnType<typeof loadActivities>>>();
  const [activityId, setActivityId] = useState("");
  /** The subject Dan tapped; undefined until he does, null when he cleared it. */
  const [picked, setPicked] = useState<string | null | undefined>();
  const [blocks, setBlocks] = useState<BlockView[]>([]);
  const [manage, setManage] = useState(false);
  const [editor, setEditor] = useState<Activity | null | undefined>();
  const [intervals, setIntervals] = useState(false);
  const [pomo, setPomo] = useState(false);
  const [round, setRound] = useState<Round | null>(null);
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

  const refresh = useCallback(async () => {
    const [timer, planned] = await Promise.all([loadSessions(db), loadBlocks(db)]);
    setSessions(timer.sessions);
    setBlocks(planned);
  }, []);

  // On opening: read when the app was last seen BEFORE anything records "now"
  // (the iPhone test page had exactly this bug), then decide whether to ask.
  useEffect(() => {
    void (async () => {
      const lastSeen = await getMeta<number>(db, LAST_SEEN);
      const savedPlan = await getMeta<number | null>(db, PLAN);
      const saved = await getMeta<Round | null>(db, ROUND);
      setRound(saved ?? null);
      const mine = await deviceId(db);
      const { sessions: all } = await loadSessions(db);
      if (!checkedOnOpen.current) {
        checkedOnOpen.current = true;
        const open = all.find((s) => s.deviceId === mine && s.state !== "finished" && !s.discarded);
        if (open && open.id !== saved?.id && lastSeen !== undefined && needsSettling(open.events, lastSeen, Date.now())) setSettle({ session: open, lastSeen });
      }
      if (savedPlan !== undefined) setPlan(savedPlan);
      const list = await loadActivities(db);
      const planned = await loadBlocks(db);
      const query = new URLSearchParams(location.hash.split("?")[1]);
      const requested = query.get("activity");
      setActivities(list);
      if (list.active.some(a => a.id === requested)) setActivityId(requested ?? "");
      else if (!query.has("pick")) {
        // Start from the study or practice block on now, as the subject already does. Not when Dan came to choose: tapping it would clear it.
        const on = planned.find(b => !b.deleted && b.start <= Date.now() && b.end > Date.now());
        const act = on && list.active.find(a => a.id === on.activityId);
        if (act && !act.subject && act.kind !== "other") setActivityId(act.id);
      }
      const active = all.find(s => s.deviceId === mine && !s.discarded && s.state !== "finished");
      if (saved && (active ? saved.id === active.id : saved.restUntil && saved.restUntil > Date.now()) && !requested) {
        setPomo(true);
        // A round started as "FM" before the subjects were activities.
        const twin = list.all.find(a => a.id === saved.activityId)?.subject;
        setActivityId(twin ? "" : saved.activityId);
        setPicked(saved.subject ?? twin);
      }
      setMe(mine);
      setSessions(all);
      setBlocks(planned);
    })();
  }, []);

  const open = sessions.find((s) => s.deviceId === me && s.state !== "finished" && !s.discarded) ?? null;

  const previous = useRef<string | undefined>(undefined);
  const [burst,setBurst]=useState("");
  useEffect(()=>{
    const last=previous.current;
    if(last && !open && sessions.some(s=>s.id===last && !s.discarded && s.state==="finished")) setBurst(last);
    previous.current=open?.id;
  },[open,sessions]);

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

  useEffect(() => {
    const failed = () => setError("Couldn’t save this round. Finish the session or reload to retry.");
    window.addEventListener("round-error", failed);
    const sub = liveQuery(() => getMeta<Round | null>(db, ROUND)).subscribe(value => {
      setRound(value ?? null);
      if (value?.restUntil) void refresh();
    });
    return () => { sub.unsubscribe(); window.removeEventListener("round-error", failed); };
  }, [refresh]);
  useEffect(() => {
    if (me && location.hash.includes("pick=1")) document.getElementById("subjects")?.focus();
  }, [me]);

  // Pick up sessions arriving from the other device.
  useEffect(() => onNewRecords(() => void refresh()), [refresh]);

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
  // Sanctuary's day runs from 04:00 to 04:00, so before then it is still yesterday's.
  const today = minuteOfDay(now) < 240 ? addDays(dayKey(now), -1) : dayKey(now);
  const openFocus = open ? focusMs(open.events, now) : 0;
  const from = londonInstant(today, 240);
  const until = londonInstant(addDays(today, 1), 240);
  const counted = open ? [...finished, { ...open, events: [...open.events, { type: "finish" as const, at: now }] }] : finished;
  const spans = creditedSpans(counted);
  const rows = counted.map(session => {
    const parts = (spans.get(session.id) ?? []).map(span => ({
      start: Math.max(from, span.from), end: Math.min(until, span.to),
    })).filter(p => p.end > p.start);
    const activity = activities?.all.find(a => a.id === session.activityId);
    return { session, parts, activity, ms: parts.reduce((sum, p) => sum + p.end - p.start, 0) };
  }).filter(row => row.ms > 0).sort((a,b) => b.parts[0]!.start - a.parts[0]!.start);
  const todayTotal = rows.reduce((sum, row) => sum + row.ms, 0);
  const position = (ms: number) => 100 * ms / (until - from) + "%";
  const longCheck = finished.find((s) => !s.confirmed && needsLongCheck(s.events, undefined, s.trimEnd));
  const subject = activities?.all.find(a => a.id === (open ? open.activityId : activityId));
  const name = subject?.name ?? (open ? "General focus" : "Choose a subject");
  const pomodoro = open ? round?.id === open.id : pomo;
  const rest = pomodoro && !open ? Math.max(0, (round?.restUntil ?? 0) - now) : 0;

  // Which subject this is (D-081): what Dan tapped, else the Chronos block on now. Only study has one.
  const studying = !subject || subject.kind === "revision" || subject.kind === "paper";
  const block = blocks.find(b => !b.deleted && b.subject && b.start <= now && b.end > now);
  const studySubject = !studying ? null : open ? open.subject : picked === undefined ? block?.subject ?? null : picked;
  // "Further Maths" says more than "General focus"; a chosen activity keeps its name beside it.
  const title = studySubject ? [subject?.subject ? null : subject?.name, shortSubject(studySubject)].filter(Boolean).join(" · ") : name;
  // Any other activity is the session's own, so it is fixed once started; a subject can be changed (D-081).
  function pickSubject(value: string | null) {
    setPicked(value);
    if (!open && !studying) setActivityId("");
    if (open) void act(async () => {
      await setSubject(db, open.id, value);
      if (round?.id === open.id) await setMeta(db, ROUND, { ...round, subject: value });
    });
  }

  function choosePlan(value: number | null) {
    setPomo(false);
    setLengthText(null);
    setPlan(value);
    void setMeta(db, PLAN, value);
  }

  // The dial.
  const typed = lengthText === null ? plan : parsePlannedLength(lengthText);
  const invalidLength = !open && !pomodoro && plan !== null && typed === null;
  const planned = pomodoro ? 25 : open ? open.plannedMin : typed ?? plan;
  const plannedMs = planned ? planned * 60_000 : null;
  const over = plannedMs !== null && openFocus > plannedMs;
  const clock = plannedMs === null ? dialClock(openFocus) : over ? `+${dialClock(openFocus - plannedMs)}` : dialClock(Math.ceil((plannedMs - openFocus) / 1000) * 1000);
  const sub = plannedMs === null
    ? open ? "no planned length" : "counts up"
    : `${Math.floor(openFocus / 60_000)} of ${planned} min${over ? " · over" : ""}`;
  const fraction = plannedMs === null ? (open ? 1 : 0) : openFocus / plannedMs;
  const status = !open ? "Ready" : open.state === "paused" ? "Paused" : "Live";

  return (
    <div className="sanctuary-grid">
    <section data-running={open?.state==="running"} className="panel focus" aria-labelledby="focus-title">
      <div className="panel-head">
        <div className="timer-heading">
          <span className="timer-icon"><Icon name="sanctuary" /></span>
          <div>
            <h2 id="focus-title">Focus timer</h2>
            {open ? <strong data-testid="active-activity">{title}</strong> :
              <a className="activity-picker" href="#subjects" onClick={e => {
                e.preventDefault();
                document.getElementById("subjects")?.focus();
              }}>{subject ? "Activity · " + name : name}</a>}
          </div>
        </div>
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
            <input aria-label="Stopped at (HH:MM)" placeholder="17:30" value={trimTo} onChange={(e) => setTrimTo(e.target.value)} inputMode="numeric" className="stop-clock" />
            <button onClick={() => act(async () => {
              const began = longCheck.events[0]!.at;
              const ended = longCheck.events[longCheck.events.length - 1]!.at;
              const end = stoppedAt(began, ended, trimTo);
              if (end === null) throw new Error(`Type a time between ${timeOfDay(began)} and ${timeOfDay(ended)}, such as 17:30`);
              await trimSession(db, longCheck.id, end);
              await confirmSession(db, longCheck.id);
              setTrimTo("");
            })}>Trim</button>
          </div>
        </div>
      )}

      <div className="timer-mode">
        {open ? (
          <span className="cap cyan"><span>● {status}</span> · {pomodoro ? "Pomodoro" : planned ? "Timer" : "Stopwatch"}</span>
        ) : (
          <div className="mode-switch" role="group" aria-label="Focus mode">
            <button aria-pressed={!plan && !pomodoro} onClick={() => choosePlan(null)}>
              <Icon name="sanctuary" />Stopwatch
            </button>
            <button aria-pressed={!!plan && !pomodoro} onClick={() => choosePlan(plan ?? 50)}>
              <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.7" aria-hidden="true">
                <path d="M4 3h16M4 21h16M6 3v4l12 10v4M18 3v4L6 17v4" />
              </svg>
              Timer
            </button>
            <button aria-pressed={pomodoro} onClick={() => setPomo(true)}>
              <svg viewBox="0 0 24 24" stroke="currentColor" fill="none" strokeWidth="1.7" aria-hidden="true">
                <path d="M3 12V9a3 3 0 0 1 3-3h14l-4-4m4 4-4 4M21 12v3a3 3 0 0 1-3 3H4l4 4m-4-4 4-4" />
              </svg>Pomodoro
            </button>
          </div>
        )}
      </div>

      <div className="mode-details">
      <div className="length-entry" data-inactive={!!open || pomodoro || plan === null}>
        <div className="presets" role="group" aria-label="Timer duration">{[25,50,90].map(n => <button key={n} aria-pressed={typed === n} onClick={() => choosePlan(n)}>{n} min</button>)}</div>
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
      </div>
      {!pomodoro && planned === null && <span className="muted">Open-ended focus · counts up</span>}
      {open && planned && !pomodoro && <span className="muted">{planned} minute session</span>}
      {pomodoro && <p className="muted">25 min focus · 5 min break</p>}
      </div>
      {burst && <i key={burst} className="finish-wave" aria-hidden="true"/>}
      <Dial fraction={rest ? 1 - rest / 300000 : fraction} label={title}
        clock={rest ? dialClock(Math.ceil(rest / 1000) * 1000) : clock}
        sub={rest ? "Break" : !open && planned ? planned + " minute session" : sub} />

      <div className="row controls">
        {rest > 0 && <button onClick={() => void setMeta(db, ROUND, null)}>Skip break</button>}
        {!rest && open?.state !== "running" && <button
          className="primary" disabled={invalidLength || !me}
          onClick={() => { armAlerts(!!planned); void act(async at => {
            if (open) return resumeSession(db, open.id, at);
            const next = await db.transaction("rw", db.records, db.meta, db.outbox, async () => {
              const id = await startSession(db, { now: at, ...(planned ? { plannedMin: planned } : {}), ...(activityId ? { activityId } : {}) });
              if (studySubject) await setSubject(db, id, studySubject);
              const value = pomodoro ? { id, activityId, subject: picked } : null;
              await setMeta(db, ROUND, value);
              return value;
            });
            setRound(next);
          }); }}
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
      <TimerAlerts />
      {error && <p className="error" role="alert">{error}</p>}

    </section>
    <div className="focus-side">
      <section className="panel">
        <h2>Today’s focus</h2>
        <div className="focus-sum">
          <strong data-testid="focus-today">{duration(todayTotal)}</strong>
          <span className="gold">+{Math.floor(todayTotal / 60000) * XP_PER_MIN} XP</span>
        </div>
        <div className="day-track" aria-hidden="true">
          {rows.map(({ session, parts, activity }) => parts.map(({ start, end }) =>
            <i key={session.id + start} style={{ left: position(start - from), width: position(end - start), background: activity?.colour }} />
          ))}
        </div>
        <div className="focus-sum muted"><span>04:00</span><span>04:00 next day</span></div>
        {!rows.length && <EmptyState>No focus recorded today.</EmptyState>}
        <button className="interval-toggle" aria-expanded={intervals} onClick={() => setIntervals(!intervals)}>
          {intervals ? "Hide" : "Show"} intervals
          <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.6"/></svg>
        </button>
        {intervals && (rows.length ? rows.map(({ session, parts, activity }) => parts.map(({ start, end }) =>
          <p key={session.id + start}>{timeOfDay(start)}–{timeOfDay(end)} · {activity?.name ?? "General focus"}</p>
        )) : <p>Start a session to see your focus intervals here.</p>)}
      </section>
      <section className="panel">
        <h2>Recent sessions</h2>
        {!rows.length && <EmptyState>No sessions yet today.</EmptyState>}
        {rows.map(({ session, activity, ms, parts }) =>
          <div className="focus-row" key={session.id}>
            <span className="muted">{timeOfDay(parts[0]!.start)}</span>
            <span>{activity?.name ?? (session.subject ? shortSubject(session.subject) : "General focus")}{activity && !activity.subject && session.subject ? ` · ${shortSubject(session.subject)}` : ""}{session.id === open?.id ? " · " + status : session.deviceId !== me ? " · other device" : ""}</span>
            <span className="mono">{duration(ms)}</span>
          </div>
        )}
      </section>
      <section className="panel" id="subjects" tabIndex={-1}>
        <h2>Subjects and activities</h2>
        <div className="subject-chips">{activities?.active.filter(a => !manage || !a.subject).map(a => {
          const selected = a.subject ? studySubject === a.subject : a.id === (open ? open.activityId : activityId);
          const ms = rows.reduce((sum, r) => sum + ((a.subject ? r.session.subject === a.subject : r.session.activityId === a.id) ? r.ms : 0), 0);
          return <button key={a.id} className="focus-row" aria-label={manage ? "Edit " + a.name : a.name}
            aria-pressed={manage ? undefined : selected} disabled={!me || !!open && !manage && !(a.subject && studying)}
            onClick={() => {
              if (manage) return setEditor(a);
              if (a.subject) pickSubject(selected ? null : a.subject);
              else setActivityId(selected ? "" : a.id);
              document.getElementById("focus-title")?.scrollIntoView({ block: "center" });
            }}>
            <i style={{ background: a.colour }} /><span>{a.name}</span>
            <span className="mono">{manage ? "Edit" : Math.floor(ms / 60000) + " min"}</span>
          </button>;
        })}</div>
        <button className="focus-link" onClick={() => setEditor(null)}>Add subject or activity</button>
        <button className="focus-link" aria-pressed={manage} onClick={() => setManage(!manage)}>
          {manage ? "Done" : "Manage subjects and activities"}
        </button>
      </section>
    </div>
    {editor !== undefined && <div className="chronos2">
      <ActivityEditor activity={editor} canDelete={(activities?.active.length ?? 0) > 1 && editor?.id !== open?.activityId}
        onCancel={() => setEditor(undefined)}
        onSave={body => act(async () => {
          if (editor) await editActivity(db, editor.id, body);
          else setActivityId(await createActivity(db, body));
          setActivities(await loadActivities(db));
          setEditor(undefined);
          setManage(false);
        })}
        onDelete={a => act(async () => {
          if (!window.confirm("Delete " + a.name + "?")) return;
          await deleteActivity(db, a.id);
          if (activityId === a.id) setActivityId("");
          setActivities(await loadActivities(db));
          setEditor(undefined);
        })} />
    </div>}
    </div>
  );
}
