/**
 * Cockpit: today at a glance (D-046, design/v1 cockpit). Everything here is
 * worked out from records on this device; nothing is stored.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { rankingInputs } from "../../../shared/src/academy/papers";
import { rank } from "../../../shared/src/academy/ranking";
import { daysBetween, lastRevised, reviseNext, type ExamDate } from "../../../shared/src/academy/revision";
import { SUBJECTS, subject as subjectById } from "../../../shared/src/academy/subjects";
import { activity, addDays, blocksOnDay, blockTitle, londonInstant, minuteOfDay, showClock, type ActivityList, type BlockView } from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";
import { creditedSpans, focusByDay, focusMs, focusSpans, needsSettling } from "../../../shared/src/timer";
import { liveSession, levelFor, xpBetween, xpLedger, xpTotals } from "../../../shared/src/xp";
import { loadAcademy, type AcademyData } from "../db/academy";
import { loadActivities, loadBlocks } from "../db/chronos";
import { finishSession, LAST_SEEN, loadSessions, openSession, pauseSession, resumeSession, type SessionView } from "../db/timer";
import { deviceId, getMeta, setMeta } from "../db/write";
import { googleStatus, listEvents, type CalEvent } from "../google";
import { db, sync, useNow } from "../state";
import { duration } from "./format";
import { Loading } from "./Shell";

const SEGMENTS = 30;
const DAY_LETTERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Monday of the London week holding `day`. */
function mondayOf(day: string): string {
  const dow = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(day, -dow);
}
const longDate = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).toUpperCase();
const examDate = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const TRANSMISSION = {
  text: "We are what we repeatedly do. Excellence, then, is not an act, but a habit.",
  author: "Will Durant",
};

interface Plan { key: string; title: string; from: number; to: number; tone: string; google: boolean }

function Reactor() {
  return (
    <svg className="reactor" viewBox="0 0 120 120" fill="none" aria-hidden="true">
      <circle cx="60" cy="60" r="57" stroke="#214962" strokeWidth="2" />
      <circle className="spin" cx="60" cy="60" r="52" stroke="#427e99" strokeWidth="4" strokeDasharray="1.5 4" />
      <circle className="spin reverse" cx="60" cy="60" r="44" stroke="#51deff" strokeWidth="2" strokeDasharray="40 8 6 10 18 60" />
      <circle cx="60" cy="60" r="34" stroke="#2b6b86" strokeWidth="3" />
      <circle cx="60" cy="60" r="22" fill="url(#core)" />
      <defs>
        <radialGradient id="core"><stop offset="0" stopColor="#c9fbff" /><stop offset=".45" stopColor="#51deff" /><stop offset="1" stopColor="#0b3d55" /></radialGradient>
      </defs>
    </svg>
  );
}

export function Cockpit() {
  const now = useNow(1000);
  const today = dayKey(now);
  const [me, setMe] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionView[]>([]);
  const [blocks, setBlocks] = useState<BlockView[]>([]);
  const [acts, setActs] = useState<ActivityList | null>(null);
  const [academy, setAcademy] = useState<AcademyData | null>(null);
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    setSessions((await loadSessions(db)).sessions);
    setBlocks(await loadBlocks(db));
    setActs(await loadActivities(db));
    setAcademy(await loadAcademy(db));
  }, []);
  useEffect(() => {
    void (async () => {
      // A session left running here for a while is settled in Sanctuary, which asks how to finish it.
      const lastSeen = await getMeta<number>(db, LAST_SEEN);
      const own = await openSession(db);
      if (own && lastSeen !== undefined && needsSettling(own.events, lastSeen, Date.now())) { location.hash = "#/sanctuary"; return; }
      setMe(await deviceId(db));
      await refresh();
      setLoaded(true);
    })();
  }, [refresh]);
  useEffect(() => sync.subscribe((s) => s.state === "idle" && void refresh()), [refresh]);
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const g = await googleStatus();
        if (g.connected && live) setEvents(await listEvents(londonInstant(today, 0), londonInstant(addDays(today, 1), 0)));
      } catch { /* Chronos shows Google problems; the Cockpit just leaves them out. */ }
    })();
    return () => { live = false; };
  }, [today]);

  /* ---------- focus and XP ---------- */
  const finished = useMemo(() => sessions.filter((s) => s.state === "finished" && !s.discarded), [sessions]);
  const open = sessions.find((s) => s.state !== "finished" && !s.discarded) ?? null;
  const mine = open && open.deviceId === me ? open : null;
  const openMs = open ? focusMs(open.events, now) : 0;
  const byDay = useMemo(() => focusByDay(finished), [finished]);
  const dayMs = (d: string) => (byDay.get(d) ?? 0) + (open && dayKey(open.events[0]!.at) === d ? openMs : 0);
  const todayMs = dayMs(today);
  // A running session counts as it goes (up to 3 hours until it is checked), so the level moves while Dan works.
  const counted = useMemo(() => {
    const live = open ? liveSession(open, now) : null;
    return live ? [...finished, live] : finished;
  }, [finished, open, now]);
  const xpInputs = useMemo(
    () => [counted, new Map((academy?.papers ?? []).map((p) => [p.id, p])), academy?.attempts ?? [], blocks] as const,
    [counted, academy, blocks],
  );
  const xpParts = useMemo(() => xpTotals(...xpInputs), [xpInputs]);
  const xpToday = useMemo(() => xpBetween(xpLedger(...xpInputs), londonInstant(today, 0)), [xpInputs, today]);
  const xp = xpParts.total;
  const level = levelFor(xp);
  const filled = Math.floor((level.into / level.cost) * SEGMENTS);
  const monday = mondayOf(today);
  const week = DAY_LETTERS.map((name, i) => ({ name, day: addDays(monday, i), ms: dayMs(addDays(monday, i)) }));
  const weekMs = week.reduce((a, d) => a + d.ms, 0);
  const weekTop = Math.max(3 * 3_600_000, ...week.map((d) => d.ms));

  /* ---------- today's plan ---------- */
  const plan = useMemo<Plan[]>(() => {
    const list = acts?.all ?? [];
    const own = new Set(blocks.filter((b) => !b.deleted).map((b) => b.id));
    const items: Plan[] = blocksOnDay(blocks, today).map((b) => ({
      key: b.id, title: blockTitle(b, list), from: b.start, to: b.end, tone: activity(b.activityId, list)?.colour ?? "#51deff", google: false,
    }));
    for (const e of events) {
      if (e.allDay || (e.blockId && own.has(e.blockId))) continue;
      items.push({ key: `${e.calendarId}/${e.id}`, title: e.title, from: e.start, to: e.end, tone: "#abbcff", google: true });
    }
    return items.sort((a, b) => a.from - b.from);
  }, [blocks, events, acts, today]);

  /* ---------- Academy ---------- */
  const exam = useMemo(() => {
    const dated = (academy?.exams ?? []).filter((e): e is ExamDate & { day: string } => !!e.day && e.day >= today);
    return dated.sort((a, b) => a.day.localeCompare(b.day) || (a.session === "AM" ? -1 : 1))[0] ?? null;
  }, [academy, today]);
  const spec = (exam && subjectById(exam.subject)) || SUBJECTS[0]!;
  const focus = useMemo(() => {
    if (!academy) return null;
    const inputs = rankingInputs(spec.id, academy.papers, academy.attempts);
    const ranking = rank(spec, inputs.papers, inputs.attempts, today);
    const weak = ranking.ranked.filter((r) => r.label === "weak" || r.adjustedShare > 0).slice(0, 3);
    const next = reviseNext(spec, ranking, lastRevised(academy.ticks, spec.id), today).slice(0, 3);
    return { weak, next };
  }, [academy, spec, today]);

  // Like Sanctuary, keep "last seen" fresh while this device's session runs, so the
  // unfinished-session check stays right when the Cockpit was the screen left open.
  useEffect(() => {
    if (!mine) return;
    const mark = () => void setMeta(db, LAST_SEEN, Date.now());
    mark();
    const id = setInterval(() => document.visibilityState === "visible" && mark(), 15_000);
    document.addEventListener("visibilitychange", mark);
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", mark); };
  }, [mine?.id]);

  const [error, setError] = useState<string | null>(null);
  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try { await fn(); } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    await refresh();
    sync.soon();
  };
  const clockNow = showClock(minuteOfDay(now));

  if (!loaded) return <Loading />;

  // Learning day: an hour back and five ahead, as in Euly.
  const winFrom = Math.floor((now - 3_600_000) / 3_600_000) * 3_600_000;
  const winTo = winFrom + 6 * 3_600_000;
  const pct = (at: number) => `${(100 * (Math.min(Math.max(at, winFrom), winTo) - winFrom)) / (winTo - winFrom)}%`;
  const inWin = (from: number, to: number) => to > winFrom && from < winTo;
  const focusLane = [...creditedSpans(finished).values()].flat().concat(open ? focusSpans(open.events, now) : []).filter((sp) => inWin(sp.from, sp.to));
  const planLane = plan.filter((p) => inWin(p.from, p.to));
  const openName = open?.activityId ? activity(open.activityId, acts?.all ?? [])?.name : null;
  const todaySessions = finished.filter((x) => dayKey(x.events[0]!.at) === today).length + (open ? 1 : 0);

  return (
    <div className="cockpit">
      <div className="cards top3">
        <section className="panel now-card" aria-labelledby="now-title">
          <div>
            <h2 id="now-title">Now</h2>
            <div className="mono">{longDate(today)}</div>
            <div className="holo" data-testid="clock">{clockNow}</div>
          </div>
          <Reactor />
        </section>

        <section className="panel level" aria-labelledby="lvl-title">
          <h2 id="lvl-title">Level {level.level}</h2>
          <div className="lvl-row">
            <div className="badge" aria-hidden="true"><span>{level.level}</span></div>
            <div className="grow">
              <div className="xp-line"><span className="num gold" data-testid="xp">{level.into.toLocaleString("en-GB")}</span><span className="mono">/ {level.cost.toLocaleString("en-GB")} XP</span></div>
              <div className="segments" role="meter" aria-label="XP to the next level" aria-valuemin={0} aria-valuemax={level.cost} aria-valuenow={level.into}>
                {Array.from({ length: SEGMENTS }, (_, i) => <i key={i} className={i < filled ? "on" : ""} />)}
              </div>
              <div className="mono small" title={`Focus ${xpParts.focus} · papers ${xpParts.papers} · plans kept ${xpParts.plans}`}>{xp.toLocaleString("en-GB")} XP in all · <span data-testid="xp-today">+{xpToday.gained.toLocaleString("en-GB")} today</span>{xpParts.held > 0 && <> · {xpParts.held.toLocaleString("en-GB")} waiting for a check in Sanctuary</>}</div>
            </div>
          </div>
        </section>

        <section className="panel" aria-labelledby="ft-title">
          <h2 id="ft-title">Focus today</h2>
          <div className="holo" data-testid="focus-today">{duration(todayMs)}</div>
          <div className="mono">{todaySessions} {todaySessions === 1 ? "session" : "sessions"}</div>
        </section>
      </div>

      <section className="panel lday" aria-labelledby="ld-title">
        <h2 id="ld-title">Learning day</h2>
        <div className="lanes">
          <div className="lane" aria-label="Calendar">
            {planLane.length === 0 && <span className="empty">Nothing planned in this window</span>}
            {planLane.map((p) => (
              <span key={p.key} className={p.google ? "seg google" : "seg"} style={{ "--tone": p.tone, left: pct(p.from), width: `calc(${pct(p.to)} - ${pct(p.from)})` } as React.CSSProperties} title={`${p.title} · ${showClock(minuteOfDay(p.from))}`}>{p.title}</span>
            ))}
          </div>
          <div className="lane" aria-label="Focus">
            {focusLane.length === 0 && <span className="empty">No focus in this window</span>}
            {focusLane.map((sp, i) => <span key={i} className="seg focus" style={{ left: pct(sp.from), width: `calc(${pct(sp.to)} - ${pct(sp.from)})` }} />)}
          </div>
          <div className="now-mark" style={{ left: pct(now) }} aria-hidden="true" />
        </div>
        <div className="hours">{Array.from({ length: 7 }, (_, i) => <time key={i}>{showClock(minuteOfDay(winFrom + i * 3_600_000))}</time>)}</div>
        <p className="hint">Top lane: your plan and Google Calendar. Bottom lane: focus Entelechy counted.</p>
      </section>

      <section className="panel session-bar" aria-labelledby="ss-title">
        <span className="ss-icon" aria-hidden="true">◷</span>
        <div className="grow">
          <h2 id="ss-title" className={open?.state === "running" ? "live" : ""}>{!open ? "No active session" : open.state === "paused" ? "Session paused" : "Active session"}</h2>
          <strong className="ss-title">{open ? `${openName ?? "Focus"} · ${duration(openMs)}${open.plannedMin ? ` of ${open.plannedMin}m` : ""}` : "Ready when you are"}</strong>
          <p className="muted">{open ? (mine ? "Counting on this device." : "Running on your other device.") : "Pick an activity in Sanctuary to start the clock."}</p>
          {error && <p className="error" role="alert">{error}</p>}
        </div>
        <div className="row">
          {mine ? (
            <>
              {mine.state === "running"
                ? <button className="primary" onClick={() => void act(() => pauseSession(db, mine.id))}>Pause</button>
                : <button className="primary" onClick={() => void act(() => resumeSession(db, mine.id))}>Resume</button>}
              <button onClick={() => void act(() => finishSession(db, mine.id))}>End</button>
            </>
          ) : !open && <a className="button primary" href="#/sanctuary">Choose an activity</a>}
        </div>
      </section>

      <div className="cards low2">
        <section className="panel schedule" aria-labelledby="sch-title">
          <div className="panel-head"><h2 id="sch-title">Today's schedule</h2><a className="cyan" href="#/chronos">Chronos →</a></div>
          {plan.length === 0 ? <p className="muted">Nothing planned today. Plan blocks in Chronos.</p> : (
            <ul>
              {plan.map((p) => {
                const live = p.from <= now && now < p.to;
                const done = p.to <= now;
                return (
                  <li key={p.key} className={live ? "live-row" : done ? "done-row" : ""} style={{ "--tone": p.tone } as React.CSSProperties}>
                    <time>{showClock(minuteOfDay(p.from))}</time>
                    <span className="title">{p.title}{p.google && <small className="gtag"> · Google</small>}</span>
                    <span className="mono">{live ? "Live" : done ? "Done" : duration(p.to - p.from)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="panel acad" aria-labelledby="ac-title">
          <h2 id="ac-title">Academy · {spec.name}</h2>
          {exam ? (
            <p className="exam-line"><strong className="num cyan" data-testid="exam-days">{daysBetween(today, exam.day) === 0 ? "Today" : `${daysBetween(today, exam.day)} ${daysBetween(today, exam.day) === 1 ? "day" : "days"}`}</strong> to {spec.name} {exam.component} · {examDate(exam.day)} {exam.session}</p>
          ) : <p className="muted">No exam dates ahead. Add them in Academy.</p>}
          {focus && focus.weak.length > 0 ? (
            <>
              <div className="cap">Weakest topics · share of marks lost</div>
              {focus.weak.map((r) => (
                <div key={r.code} className="weak-row">
                  <div className="between"><span>{r.code} {r.title}</span><span className="mono">{Math.round(r.adjustedShare * 100)}%</span></div>
                  <div className="bar"><i style={{ width: `${Math.round(r.adjustedShare * 100)}%` }} /></div>
                </div>
              ))}
            </>
          ) : focus && focus.next.length > 0 ? (
            <>
              <div className="cap">Revise next</div>
              <ul className="next">
                {focus.next.map((n) => <li key={n.code}><span>{n.code} {n.title}</span><small className="muted">{n.why}</small></li>)}
              </ul>
            </>
          ) : <p className="muted">Log a past paper to see your weakest topics.</p>}
          <a className="button wide" href="#/academy">Open Academy →</a>
        </section>

      </div>

      <section className="panel week" aria-labelledby="wk-title">
        <div className="panel-head"><h2 id="wk-title">This week</h2><span className="mono"><span data-testid="week">{duration(weekMs)}</span> focused</span></div>
        <div className="days">
          {week.map((d) => (
            <div key={d.day} className={d.day === today ? "day today" : "day"}>
              <strong>{d.name}</strong>
              <span>{new Date(`${d.day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })}</span>
              <span className="mono">{d.day > today ? "–" : d.ms ? duration(d.ms) : "No focus"}</span>
              <i style={{ width: `${(100 * d.ms) / weekTop}%` }} aria-hidden="true" />
            </div>
          ))}
        </div>
      </section>

      <section className="panel transmission" aria-labelledby="transmission-title">
        <h2 id="transmission-title">Transmission</h2>
        <figure>
          <blockquote>“{TRANSMISSION.text}”</blockquote>
          <figcaption>{TRANSMISSION.author}</figcaption>
        </figure>
      </section>
    </div>
  );
}
