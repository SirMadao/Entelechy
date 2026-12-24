import "./Reactor.css";
import { AddPractice, DailyWords } from "./CockpitExtras";
import { loadPractice } from "../db/practice";
import { PRACTICE_ACTIVITY, type PracticeItem } from "../../../shared/src/practice";
import { InstrumentLayer, ReactorSweep, SecondHand, Vortex } from "./ReactorSweep";
import { Count } from "./HudEffects";
import { NexusBrief } from "./NexusBrief";
import "./DayRecap.css";
import { LearningDay } from "./LearningDay";
import { Insignia } from "./Insignia";
import { creditOf, randomQuote } from "../../../shared/src/athena";
import { loadAthena } from "../db/athena";
import { PLACEHOLDER_QUOTE } from "../../../shared/src/practice";
import { QuestSummary } from "./Odyssey";
/**
 * Cockpit: today at a glance (D-046, design/v1 cockpit). Everything here is
 * worked out from records on this device; nothing is stored.
 */
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { rankingInputs } from "../../../shared/src/academy/papers";
import { rank } from "../../../shared/src/academy/ranking";
import { daysBetween, lastRevised, reviseNext, type ExamDate } from "../../../shared/src/academy/revision";
import { dueIn, redoList } from "../../../shared/src/academy/redo";
import { SUBJECTS, subject as subjectById } from "../../../shared/src/academy/subjects";
import { activity, addDays, blocksOnDay, blockTitle, londonInstant, minuteOfDay, showClock, type ActivityList, type BlockView } from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";
import { creditedSpans, focusByDay, focusMs, focusSpans, needsSettling } from "../../../shared/src/timer";
import { heldXp, ledgerTotals, levelFor, liveSession, xpBetween } from "../../../shared/src/xp";
import { SleepBar } from "./SleepBar";
import { loadHealth } from "../db/health";
import type { Health } from "../../../shared/src/health";
import { AthleteToday } from "./AthleteToday";
import { loadAthlete, type AthleteData } from "../db/athlete";
import { loadAcademy, toggleTick, type AcademyData } from "../db/academy";
import { armAlerts } from "../alerts";
import { minutesLeft, startBlock } from "./rounds";
import { TodosToday } from "./Todos";
import { loadTodos } from "../db/todos";
import type { Todo } from "../../../shared/src/todos";
import { loadActivities, loadBlocks } from "../db/chronos";
import { loadProgressionChoices, progressOf, type ProgressionChoices } from "../db/progression";
import { currentSession, finishSession, LAST_SEEN, loadSessions, pauseSession, resumeSession, type SessionView } from "../db/timer";
import { deviceId, getMeta, setMeta } from "../db/write";
import { googleStatus, listEvents, type CalEvent } from "../google";
import { db, onNewRecords, sync } from "../state";
import { clock, duration } from "./format";
import { Icon } from "./Icon";
import { EmptyState, Loading } from "./Shell";

/** How long Google events are shown before they are read again. */
const GOOGLE_EVERY_MS = 5 * 60_000;
const DAY_LETTERS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Monday of the London week holding `day`. */
function mondayOf(day: string): string {
  const dow = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;
  return addDays(day, -dow);
}
// The clock ticks every second. Keep the three date formatters between renders.
const dateFormat = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC", ...options });
const weekdayFormat = dateFormat({ weekday: "short" });
const examFormat = dateFormat({ year: "numeric" });
const weekFormat = dateFormat({});
const longDate = (day: string) => weekdayFormat.format(new Date(`${day}T12:00:00Z`)).toUpperCase();
const examDate = (day: string) => examFormat.format(new Date(`${day}T12:00:00Z`));

interface Plan { key: string; title: string; from: number; to: number; tone: string; google: boolean }

function ScaleRing() {
  return (
    <g>
      <circle cx="100" cy="100" r="94" pathLength="120" strokeWidth="3" strokeDasharray=".18 .82" opacity=".55" />
      <circle cx="100" cy="100" r="94" pathLength="24" strokeWidth="6" strokeDasharray=".045 .955" />
      <circle cx="100" cy="100" r="97" pathLength="100" strokeDasharray="6 1 1 1 9 7" opacity=".7" />
      {[0, 90, 180, 270].map(angle => (
        <path key={angle} transform={`rotate(${angle} 100 100)`} fill="currentColor" stroke="none" d="M96 2h8l-4 7z" />
      ))}
    </g>
  );
}

function CounterRing() {
  return (
    <g>
      <circle cx="100" cy="100" r="86" pathLength="100" strokeWidth="2" strokeDasharray="8 2 1 1 11 2" opacity=".65" />
      <circle cx="100" cy="100" r="82" pathLength="100" strokeDasharray="1 1 12 2 4 5" opacity=".45" />
      <circle className="sweep" cx="100" cy="100" r="86" pathLength="100" strokeWidth="3" strokeDasharray="6 94" />
    </g>
  );
}

/** Only the fine outer scale turns. The gold arc stays aligned with the XP meter. */
function InstrumentRim() {
  return (
    <InstrumentLayer motion="spin scale-ring reverse">
      <circle cx="100" cy="100" r="97" opacity=".3" />
      <circle cx="100" cy="100" r="92" pathLength="96" strokeDasharray=".18 .82" strokeWidth="6" opacity=".74" />
      <circle cx="100" cy="100" r="85" pathLength="120" strokeDasharray="7 2 1 2 3 5" strokeWidth="2.5" opacity=".65" />
    </InstrumentLayer>
  );
}

// Parts that turn together share one drawing: every moving layer is redrawn on every frame.
const Reactor = memo(function Reactor() {
  return (
    <div className="reactor" aria-hidden="true">
      <InstrumentLayer>
        <circle cx="100" cy="100" r="98" fill="var(--bg)" stroke="none" />
        <circle cx="100" cy="100" r="98" opacity=".22" />
        <circle cx="100" cy="100" r="90" opacity=".35" />
        <circle cx="100" cy="100" r="76" opacity=".3" />
        <circle cx="100" cy="100" r="63" strokeWidth="8" opacity=".34" />
        <circle cx="100" cy="100" r="57" opacity=".4" />
      </InstrumentLayer>
      <InstrumentLayer motion="spin scale-ring">
        <ScaleRing />
        <circle cx="100" cy="100" r="72" pathLength="100" strokeDasharray="10 2 2 1 9 1" strokeWidth="2" />
      </InstrumentLayer>
      <InstrumentLayer motion="spin reverse coil-layer">
        <CounterRing />
        <circle className="coils" cx="100" cy="100" r="63" pathLength="20" strokeWidth="8" strokeDasharray=".81 .19" />
      </InstrumentLayer>
      <ReactorSweep centre={100} radius={83} />
      <Vortex />
      <SecondHand />
      <InstrumentLayer motion="reactor-bezel">
        <circle cx="100" cy="100" r="97" pathLength="360" strokeDasharray="18 3 2 3 9 55" strokeWidth="2" />
        {[0, 90, 180, 270].map(angle => <g key={angle} transform={`rotate(${angle} 100 100)`}>
          <path d="M86 3H114L107 11H93Z" fill="var(--field)" stroke="var(--line-control)" />
          <path d="M94 6H106M100 12V19" stroke="var(--xp)" strokeWidth="2" />
          <path d="M91 45L94 48H106L109 45" stroke="var(--accent-bright)" />
        </g>)}
        <circle cx="100" cy="100" r="8" pathLength="24" strokeDasharray="4 2" stroke="var(--accent-bright)" />
      </InstrumentLayer>
    </div>
  );
});

const LevelBadge = memo(function LevelBadge({ level, fraction }: { level: number; fraction: number }) {
  const [pulse, setPulse] = useState(0);
  const lit = pulse > 0;
  useEffect(() => {
    if (!pulse) return;
    const id = window.setTimeout(() => setPulse(0), 520);
    return () => window.clearTimeout(id);
  }, [pulse]);

  return (
    <button type="button" className="badge link" aria-label={`Illuminate level ${level} badge`}
      data-lit={lit} onClick={() => setPulse(n => n + 1)}>
      <InstrumentRim />
      <svg viewBox="0 0 200 200" fill="none">
        <circle cx="100" cy="100" r="72" stroke="var(--line)" strokeWidth="10" />
        <circle className="level-arc" cx="100" cy="100" r="72" transform="rotate(-90 100 100)"
          pathLength="1" stroke="var(--xp)" strokeWidth="10" strokeDasharray={`${fraction} 1`} />
      </svg>
      <span>{level}</span>
    </button>
  );
});

// Only an active stopwatch displays seconds. Align the idle clock to the
// minute boundary and catch up immediately after returning to the tab.
function useDisplayTime(seconds: boolean) {
  const [, refreshClock] = useState(0);
  useEffect(() => {
    let timer: number;
    const tick = () => {
      clearTimeout(timer);
      refreshClock(n => n + 1);
      if (!document.hidden) schedule();
    };
    function schedule() {
      timer = window.setTimeout(tick, seconds ? 1000 : 60000 - Date.now() % 60000);
    }
    if (!document.hidden) schedule();
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [seconds]);
  return Date.now();
}

export function Cockpit() {
  const [sessions, setSessions] = useState<SessionView[]>([]);
  const now = useDisplayTime(sessions.some(s => s.state !== "finished" && !s.discarded));
  const today = dayKey(now);
  // One roll each time Cockpit opens: the quote is random, and stays put while Dan is here.
  const [roll] = useState(() => Math.random());
  const [library, setLibrary] = useState<Awaited<ReturnType<typeof loadAthena>> | null>(null);
  const quote = useMemo(() => (library ? randomQuote(library.entries, roll) : null), [library, roll]);
  const [items,setItems]=useState<PracticeItem[]>([]);
  const [me, setMe] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<BlockView[]>([]);
  const [acts, setActs] = useState<ActivityList | null>(null);
  const [academy, setAcademy] = useState<AcademyData | null>(null);
  const [choices, setChoices] = useState<ProgressionChoices>({ quests: [], worn: null });
  const [athlete, setAthlete] = useState<AthleteData | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [todos, setTodos] = useState<Todo[]>([]);
  const [events, setEvents] = useState<CalEvent[]>([]);
  const [loaded, setLoaded] = useState(false);

  const asked = useRef(0);
  const shown = useRef(0); // which refresh is on screen; 0 before the first
  const refresh = useCallback(async () => {
    const turn = ++asked.current;
    // Read together and shown together: XP, quests and titles are worked out once, not after each read.
    const [timer, blocks, acts, academy, items, choices, athlete, todos, library, health] = await Promise.all([
      loadSessions(db), loadBlocks(db), loadActivities(db), loadAcademy(db), loadPractice(db), loadProgressionChoices(db), loadAthlete(db), loadTodos(db), loadAthena(db), loadHealth(db),
    ]);
    if (shown.current === 0) {
      const [lastSeen, own] = await Promise.all([getMeta<number>(db, LAST_SEEN), deviceId(db)]);
      // A session left running here for a while is settled in Sanctuary, which asks how to finish it.
      const left = timer.sessions.find((s) => s.deviceId === own && s.state !== "finished" && !s.discarded);
      if (left && lastSeen !== undefined && needsSettling(left.events, lastSeen, Date.now())) { location.hash = "#/sanctuary"; return; }
      setMe(own);
    }
    // A slower, earlier read must not put back what a later one has replaced.
    if (turn < shown.current) return;
    shown.current = turn;
    setLibrary(library);
    setHealth(health);
    setSessions(timer.sessions);
    setBlocks(blocks);
    setActs(acts);
    setAcademy(academy);
    setItems(items);
    setChoices(choices);
    setAthlete(athlete);
    setTodos(todos);
    setLoaded(true);
  }, []);
  // Its first call, as soon as the records have been counted, is what fills the screen.
  useEffect(() => onNewRecords(() => void refresh()), [refresh]);
  useEffect(() => {
    let live = true;
    let last = 0;
    const load = async () => {
      last = Date.now();
      try {
        const g = await googleStatus();
        const found = g.connected ? await listEvents(londonInstant(today, 0), londonInstant(addDays(today, 1), 0)) : [];
        if (live) setEvents(found);
      } catch { /* Chronos shows Google problems; the Cockpit keeps what it last read. */ }
    };
    void load();
    // The Cockpit is often left open all day: read again when Dan comes back to it, and every so often.
    const again = () => { if (!document.hidden && Date.now() - last >= GOOGLE_EVERY_MS) void load(); };
    const timer = setInterval(again, GOOGLE_EVERY_MS);
    document.addEventListener("visibilitychange", again);
    return () => { live = false; clearInterval(timer); document.removeEventListener("visibilitychange", again); };
  }, [today]);

  /* ---------- focus and XP ---------- */
  const finished = useMemo(() => sessions.filter((s) => s.state === "finished" && !s.discarded), [sessions]);
  const open = currentSession(sessions, me, now);
  const mine = open && open.deviceId === me ? open : null;
  const openMs = open ? focusMs(open.events, now) : 0;
  const credited = useMemo(() => creditedSpans(finished), [finished]);
  const byDay = useMemo(() => focusByDay(finished, undefined, credited), [finished, credited]);
  const dayMs = (d: string) => (byDay.get(d) ?? 0) + (open && dayKey(open.events[0]!.at) === d ? openMs : 0);
  const todayMs = dayMs(today);
  // A running session counts as it goes (up to 3 hours until it is checked), so the level moves while Dan works.
  // XP is earned per focused minute, so the totals only need a new "now" once a minute.
  // Working them out every second blocked the page long enough to stall the animations.
  const minute = Math.floor(now / 60_000) * 60_000;
  const live = useMemo(() => (open ? liveSession(open, minute) : null), [open, minute]);
  // Titles, quests and achievements (D-054); quest rewards count towards the level. Their screens are ChatGPT's to design.
  const prog = useMemo(() => academy && athlete && progressOf({
    sessions, papers: academy.papers, attempts: academy.attempts, exams: academy.exams, blocks, athlete: athlete.events, todos, choices,
  }, live ? minute : Math.max(minute, Date.now()), live), [sessions, academy, blocks, choices, athlete, todos, minute, live]);
  // The ledger already holds every gain (D-054, D-055, D-065); time still to be checked isn't one yet.
  const held = useMemo(() => heldXp(live ? [...finished, live] : finished), [finished, live]);
  const xpParts = useMemo(() => ledgerTotals(prog?.ledger ?? [], held), [prog, held]);
  const xpToday = useMemo(() => xpBetween(prog?.ledger ?? [], londonInstant(today, 0)), [prog, today]);
  const xp = xpParts.total;
  const level = levelFor(xp);
  const fraction = level.into / level.cost;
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
  const redos = useMemo(() => academy ? redoList(academy.papers, academy.attempts, academy.redos, academy.exams, today).filter((i) => dueIn(i, today) <= 0).length : 0, [academy, today]);
  const spec = (exam && subjectById(exam.subject)) || SUBJECTS[0]!;
  const focus = useMemo(() => {
    if (!academy) return null;
    const inputs = rankingInputs(spec.id, academy.papers, academy.attempts);
    const ranking = rank(spec, inputs.papers, inputs.attempts, today);
    const weak = ranking.ranked.filter((r) => r.label === "weak" || r.adjustedShare > 0).slice(0, 3);
    const next = reviseNext(spec, ranking, lastRevised(academy.ticks, spec.id), today).slice(0, 3);
    // Topics ticked today stay in reach here, so a wrong tick can be undone.
    const last = lastRevised(academy.ticks, spec.id);
    const ticked = spec.topics.filter(([code]) => last[code] === today && !weak.some((r) => r.code === code) && !next.some((r) => r.code === code));
    return { weak, next, last, ticked };
  }, [academy, spec, today]);
  const ticking = useRef(false);
  const revise = (code: string) => {
    if (!academy || ticking.current) return;
    ticking.current = true;
    void act(() => toggleTick(db, academy.ticks, spec.id, code, today)).finally(() => { ticking.current = false; });
  };
  const tickFor = (code: string, title: string) => {
    const done = focus?.last[code] === today;
    return <button className={`tick${done ? " done" : ""}`} aria-pressed={done} aria-label={done ? `Undo: revised ${title} today` : `Mark ${title} revised today`}
      title={done ? "Revised today (click to undo)" : "Mark revised today"} onClick={() => revise(code)}>✓</button>;
  };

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

  if (!loaded || !prog) return <Loading />;

  const winFrom = londonInstant(today, 0);
  const winTo = londonInstant(addDays(today, 1), 0);
  const pct = (at: number) => `${(100 * (Math.min(Math.max(at, winFrom), winTo) - winFrom)) / (winTo - winFrom)}%`;
  const inWin = (from: number, to: number) => to > winFrom && from < winTo;
  const focusLane = [...credited.values()].flat().concat(open ? focusSpans(open.events, now) : []).filter((sp) => inWin(sp.from, sp.to));
  const planLane = plan.filter((p) => inWin(p.from, p.to));
  const openName = open?.activityId ? activity(open.activityId, acts?.all ?? [])?.name : null;
  // Use the same credited spans and start-day attribution as the combined total.
  const onToday = (s: SessionView) => dayKey(s.events[0]!.at) === today;
  const sessionsToday = finished.filter(onToday);
  if (open && onToday(open)) sessionsToday.push(open);
  const todaySessions = sessionsToday.length;
  const practice = acts?.active.filter(a => a.kind === "practice") ?? [];
  const practiceTime = new Map<string, number>();
  let practiceMs = 0;
  let otherMs = 0; // Gym, stretches, reading: on the timer, but not study.
  for (const s of sessionsToday) {
    const kind = s.activityId ? activity(s.activityId, acts?.all ?? [])?.kind : undefined;
    if (!s.activityId || (kind !== "practice" && kind !== "other")) continue;
    const ms = s === open ? openMs : (credited.get(s.id) ?? []).reduce((sum, span) => sum + span.to - span.from, 0);
    if (kind === "other") { otherMs += ms; continue; }
    practiceMs += ms;
    practiceTime.set(s.activityId, (practiceTime.get(s.activityId) ?? 0) + ms);
  }
  const nextPlan = plan.find(p => p.to > now);
  // The study or practice block on now can be started from here. Gym and stretches are logged in Athlete.
  const startable = open ? undefined : blocksOnDay(blocks, today).flatMap((block) => {
    const act = block.start <= now && block.end > now ? activity(block.activityId, acts?.all ?? []) : undefined;
    return act && act.kind !== "other" ? [{ block, act }] : [];
  })[0];
  const upcoming = plan.find(p => p.from > now);
  const elapsed = plan.filter(p => p.to <= now);
  const lastPlan = elapsed[elapsed.length - 1];
  const recapMs = lastPlan ? focusLane.reduce((ms, span) =>
    ms + Math.max(0, Math.min(span.to, lastPlan.to) - Math.max(span.from, lastPlan.from, winFrom)), 0) : 0;
  const windowMs = (span: { from: number; to: number }) => Math.min(winTo, span.to) - Math.max(winFrom, span.from);
  const windowFocus = focusLane.reduce((sum, span) => sum + windowMs(span), 0);
  const plannedMs = (open?.plannedMin ?? 0) * 60_000;

  return (
    <div className="cockpit">
      <div className="cards top3">
        <section className="panel now-card" aria-labelledby="now-title">
          <div>
            <h2 id="now-title">Now</h2>
            <div className="mono date-line"><Icon name="chronos" />{longDate(today)}</div>
            <div className="clock" data-testid="clock">{clockNow}</div>
            <div className="day-scale" aria-hidden="true">
              <i style={{ transform: `scaleX(${minuteOfDay(now) / 1440})` }} />
            </div>
          </div>
          <Reactor />
        </section>

        <section className="panel level" aria-labelledby="lvl-title">
          <div className="level-heading">
            <h2 id="lvl-title">Level {level.level}</h2>
            <a className="worn-title" href="#/odyssey?tab=titles">
              <Insignia id={prog.worn.id} />{prog.worn.name}
            </a>
          </div>
          <div className="lvl-row">
            <LevelBadge level={level.level} fraction={fraction} />
            <div className="grow">
              <div className="xp-line"><span className="xp-value gold" data-testid="xp"><Count value={level.into}/></span><span className="mono">/ {level.cost.toLocaleString("en-GB")} XP</span></div>
              <div className="charge" style={{ "--at": fraction } as React.CSSProperties}><div className="segments" role="meter" aria-label="XP to the next level" aria-valuemin={0} aria-valuemax={level.cost} aria-valuenow={level.into}>
                <i style={{ width: `${fraction * 100}%` }} />
              </div><span className="charge-tip" aria-hidden="true" /></div>
              <div className="mono small" title={`${prog.worn.name} · Focus ${xpParts.focus} · papers ${xpParts.papers} · plans kept ${xpParts.plans} · quests ${xpParts.quests} · Athlete ${xpParts.athlete} · to-dos ${xpParts.todos}`}>{xp.toLocaleString("en-GB")} XP in all · <span data-testid="xp-today">+{xpToday.gained.toLocaleString("en-GB")} today</span>{xpParts.held > 0 && <> · {xpParts.held.toLocaleString("en-GB")} waiting for a check in Sanctuary</>}</div>
            </div>
          </div>
          <a className="button od-open" href="#/odyssey">Open Odyssey →</a>
        </section>

        <section className="panel focus-summary" aria-labelledby="ft-title">
          <h2 id="ft-title">Focus today</h2>
          <div className="split">
            <div><div className="cap">Study</div><strong><Count value={Math.floor((todayMs - practiceMs - otherMs) / 60000)}/> min</strong></div>
            <div><div className="cap">Practice</div><strong><Count value={Math.floor(practiceMs / 60000)}/> min</strong></div>
            {otherMs >= 60000 && <div><div className="cap">Other</div><strong><Count value={Math.floor(otherMs / 60000)}/> min</strong></div>}
          </div>
          <div className="mono focus-total"><span data-testid="focus-today">{duration(todayMs)}</span> focused · {todaySessions} {todaySessions === 1 ? "session" : "sessions"}</div>
        </section>
      </div>

      <section className="panel session-bar" aria-labelledby="ss-title">
        <span className="ss-icon"><Icon name="sanctuary" /></span>
        <div className="grow">
          <h2 id="ss-title" className={open?.state === "running" ? "running" : ""}>{!open ? "No active session" : open.state === "paused" ? "Session paused" : "Active session"}</h2>
          <strong className="ss-title">{open ? openName ?? "Focus" : nextPlan?.title ?? "Ready when you are"}</strong>
          {!open && <p className="muted">{nextPlan
            ? `${nextPlan.from <= now ? "Scheduled now" : "Up next"} · ${showClock(minuteOfDay(nextPlan.from))} – ${showClock(minuteOfDay(nextPlan.to))}`
            : "Choose an activity to start your timer."}</p>}
          {open && !mine && <p className="muted">On your other device</p>}
          {error && <p className="error" role="alert">{error}</p>}
        </div>
        {open && (
          <div className="session-time">
            <strong>{clock(openMs)}</strong>
            {plannedMs > 0 && <span className="mono"> / {open.plannedMin} min</span>}
            {plannedMs > 0 && <progress aria-label="Session progress" max={plannedMs} value={Math.min(plannedMs, openMs)} />}
          </div>
        )}
        <div className="row">
          {mine ? (
            <>
              {mine.state === "running"
                ? <button className="primary" onClick={() => void act(() => pauseSession(db, mine.id))}>Pause</button>
                : <button className="primary" onClick={() => void act(() => resumeSession(db, mine.id))}>Resume</button>}
              <button title="End session" onClick={() => void act(() => finishSession(db, mine.id))}>End</button>
            </>
          ) : !open && <>
            {startable && <button className="primary" onClick={() => { armAlerts(true); void act(() => startBlock(startable.block, startable.act)); }}>
              <Icon name="sanctuary" />Start {startable.act.name}, {minutesLeft(startable.block, now)} min</button>}
            <a className={startable ? "button" : "button primary"} href="#/sanctuary?pick=1">{!startable && <Icon name="sanctuary" />}Choose an activity</a>
          </>}
        </div>
      </section>

      {health && <SleepBar health={health} now={now} changed={refresh} />}

      <LearningDay start={winFrom} end={winTo} summary={<>{planLane.length} planned · {duration(windowFocus)} focus</>}>
        <div className="lanes">
          <div className="lane" aria-label="Calendar">
            {planLane.length === 0 && <span className="empty">Nothing planned today</span>}
            {planLane.map((p) => (
              <span key={p.key} className={p.google ? "seg google" : "seg"} style={{ "--tone": p.tone, left: pct(p.from), width: `calc(${pct(p.to)} - ${pct(p.from)})` } as React.CSSProperties} title={`${p.title} · ${showClock(minuteOfDay(p.from))}`}><span>{p.title}</span><b aria-hidden="true">{p.title.split(" · ")[0]?.slice(0, 3)}</b></span>
            ))}
          </div>
          <div className="lane" aria-label="Focus">
            {focusLane.length === 0 && <span className="empty">No focus today</span>}
            {focusLane.map((sp, i) => <span key={i} className="seg focus" title={duration(windowMs(sp))} style={{ left: pct(sp.from), width: `calc(${pct(sp.to)} - ${pct(sp.from)})` }}><span>{duration(windowMs(sp))}</span></span>)}
          </div>
          {now >= winFrom && now <= winTo && <div className="now-mark" style={{ left: pct(now) }} aria-hidden="true" />}
        </div>
      </LearningDay>
      {(lastPlan || upcoming) && <section className="panel day-recap" aria-label="Learning recap">
        {lastPlan && <div><h2>Last window</h2><strong>{lastPlan.title}</strong>
          <div className="mono">{showClock(minuteOfDay(lastPlan.from))} – {showClock(minuteOfDay(lastPlan.to))} · {duration(recapMs)} focused</div>
        </div>}
        {upcoming && <div><h2>Next planned</h2><strong>{upcoming.title}</strong>
          <div className="mono">{showClock(minuteOfDay(upcoming.from))} · {duration(upcoming.to - upcoming.from)}</div>
        </div>}
      </section>}

      <TodosToday todos={todos} today={today} changed={(work) => void act(work)} />

      <div className="cards lower">
        <section className="panel schedule" aria-labelledby="sch-title">
          <div className="panel-head"><h2 id="sch-title">Today’s schedule</h2><a className="button od-chronos" href="#/chronos">Open Chronos →</a></div>
          {plan.length === 0 ? <EmptyState>Nothing planned today. Plan blocks in Chronos.</EmptyState> : (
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
            <p className="exam-line"><strong className="exam-days cyan" data-testid="exam-days">{daysBetween(today, exam.day) === 0 ? "Today" : `${daysBetween(today, exam.day)} ${daysBetween(today, exam.day) === 1 ? "day" : "days"}`}</strong> to {spec.name} {exam.component} · {examDate(exam.day)} {exam.session}</p>
          ) : <EmptyState>No exam dates ahead. Add them in Academy.</EmptyState>}
          {focus && focus.weak.length > 0 ? (
            <>
              <div className="cap">Revise next · marks lost</div>
              {focus.weak.map((r) => (
                <div key={r.code} className="weak-row">
                  <div className="between"><span>{r.code} {r.title}</span><span className="mono">{Math.round(r.adjustedShare * 100)}%</span>{tickFor(r.code, r.title)}</div>
                  <div className="bar"><i style={{ width: `${Math.round(r.adjustedShare * 100)}%` }} /></div>
                </div>
              ))}
            </>
          ) : focus && focus.next.length > 0 ? (
            <>
              <div className="cap">Revise next</div>
              <ul className="next">
                {focus.next.map((n) => <li key={n.code}><div className="between"><span>{n.code} {n.title}</span>{tickFor(n.code, n.title)}</div><small className="muted">{n.why}</small></li>)}
              </ul>
            </>
          ) : <p className="muted">Log a past paper to see your weakest topics.</p>}
          {focus && focus.ticked.length > 0 && <>
            <div className="cap revised-cap">Revised today</div>
            <ul className="next">{focus.ticked.map(([code, title]) => <li key={code}><div className="between"><span>{code} {title}</span>{tickFor(code, title)}</div></li>)}</ul>
          </>}
          {redos > 0 && <p className="small" data-testid="redos-due">{redos} past-paper question{redos === 1 ? "" : "s"} to redo</p>}
          <a className="button wide" href="#/academy">Open Academy →</a>
        </section>

        <div className="daily-stack">
          <section className="panel transmission" aria-labelledby="transmission-title">
            <h2 id="transmission-title">Transmission</h2>
            <figure>
              <DailyWords key={quote?.id} text={quote?.text ?? PLACEHOLDER_QUOTE.text}/>
              {quote && <figcaption><a href={`#/athena?quote=${quote.id}`}>{creditOf(quote, library!.sources) || "Open in Athena"}</a></figcaption>}
            </figure>
          </section>

          <section className="panel practice-card" aria-labelledby="practice-title">
            <h2 id="practice-title">Practice</h2>
            {practice.map(a => (
              <div className="practice-line" key={a.id}>
                <a className="practice-launch" href={"#/sanctuary?activity=" + encodeURIComponent(a.id)}><strong><i style={{ backgroundColor: a.colour }} />{a.name} →</strong></a>
                <span className="mono">{practiceTime.get(a.id) ? `${duration(practiceTime.get(a.id)!)} today` : `${a.defaultMin} min suggested`}</span>
              </div>
            ))}
            {!practice.length && <p className="muted">Add a practice activity in Chronos.</p>}
            {items.map(item=><a key={item.id} className="exercise-link" href={"#/sanctuary?activity="+encodeURIComponent(PRACTICE_ACTIVITY[item.domain])}>
              {item.title} · {item.domain} · {item.minutes} min
            </a>)}
            <div className="practice-actions"><a className="button" href="#/sanctuary">Open Sanctuary</a>
            <AddPractice refresh={refresh}/></div>
          </section>
        </div>
      </div>

      <section className="panel week" aria-labelledby="wk-title">
        <div className="panel-head"><h2 id="wk-title">This week</h2><span className="mono"><span data-testid="week">{duration(weekMs)}</span> focused</span><a className="button" href="#/observatory?tab=review">Weekly review →</a></div>
        <div className="days">
          {week.map((d) => (
            <div key={d.day} className={d.day === today ? "day today" : "day"}>
              <strong>{d.name}</strong>
              <span>{weekFormat.format(new Date(`${d.day}T12:00:00Z`))}</span>
              <span className="mono">{d.day > today ? "–" : d.ms ? duration(d.ms) : "No focus"}</span>
              <i style={{ height: `${(44 * d.ms) / weekTop}px` }} aria-hidden="true" />
            </div>
          ))}
        </div>
      </section>

      {athlete && <AthleteToday log={athlete} today={today}/>}
      <NexusBrief key={today} day={today} />
      <QuestSummary prog={prog} now={now} />
    </div>
  );
}
