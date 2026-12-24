import { british } from "./format";
import { playReward } from "./InterfaceSounds";
import "./PanelStacks.css";
import { Count } from "./HudEffects";
import { PRACTICE_ACTIVITY } from "../../../shared/src/practice";
import "./Awards.css";
import { Insignia } from "./Insignia";
import { activity } from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";
import { daysBetween, daysText } from "../../../shared/src/academy/revision";
import { loadAthlete } from "../db/athlete";
import { paperName } from "../../../shared/src/academy/papers";
import { liveQuery } from "dexie";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { SUBJECTS } from "../../../shared/src/academy/subjects";
import {
  FRESH_UNLOCK_MS, freshUnlocks, loggedAt, QUESTS_PER_WEEK, SWEEP_XP, weekOf, weekEnd,
  type Progression, type QuestStatus, type AchievementStatus, type TitleStatus,
} from "../../../shared/src/progression";
import { liveSession, levelCost } from "../../../shared/src/xp";
import { loadMarks } from "../db/academy";
import { loadBlocks, loadActivities } from "../db/chronos";
import { loadTodos } from "../db/todos";
import { acceptQuest, dropQuest, loadProgressionChoices, progressOf, wearTitle } from "../db/progression";
import { currentSession, loadSessions } from "../db/timer";
import { getMeta } from "../db/write";
import { db, sync, useNow } from "../state";
import { Icon } from "./Icon";
import { EmptyState, Loading } from "./Shell";
import "../styles/odyssey.css";

async function readData() {
  const [{ sessions }, academy, blocks, choices, athlete, activities, todos, me] = await Promise.all([
    loadSessions(db), loadMarks(db), loadBlocks(db), loadProgressionChoices(db), loadAthlete(db), loadActivities(db), loadTodos(db), getMeta<string>(db, "deviceId"),
  ]);
  const finished = sessions.filter(s => !s.discarded && s.state === "finished");
  // Read-only here: this runs inside a live query, which may not write (deviceId() can).
  return { sessions, me: me ?? null, finished, academy, blocks, choices, athlete, activities, todos };
}
type Data = Awaited<ReturnType<typeof readData>>;

function calculate(data: Data, now: number) {
  const { sessions, blocks, todos, choices } = data;
  // This device's session, or a recent one on another device (review 006, S2).
  const open = currentSession(data.sessions, data.me, now);
  // To the minute, as on Cockpit: XP is earned per minute, and the two share one answer.
  const minute = Math.floor(now / 60_000) * 60_000;
  const live = open && liveSession(open, minute);
  return progressOf({ sessions, ...data.academy, blocks, athlete: data.athlete.events, todos, choices }, live ? minute : now, live);
}

function current(prog: Progression, now: number) {
  const week = weekOf(now);
  return prog.quests.filter(q => q.week === week && (q.state === "active" || q.state === "complete"));
}

function Meter({ have, need }: { have: number; need: number }) {
  return <div className="od-meter" aria-hidden="true"><i style={{ width: Math.min(100, 100 * have / need) + "%" }} /></div>;
}

function Progress({ q }: { q: QuestStatus }) {
  return <>
    <Meter have={q.have} need={q.need} />
    <span className="od-stat">{q.state === "complete" ? "✓ Complete" : Math.floor(q.have * 100) / 100 + " / " + q.need + " " + q.unit}</span>
  </>;
}

export function QuestSummary({ prog, now }: { prog: Progression; now: number }) {
  const quests = current(prog, now);
  return <section className="panel quest-summary">
    <div className="panel-head"><h2>This week’s quests</h2><a className="button od-chronos" href="#/odyssey">Odyssey →</a></div>
    {quests.length ? <div className="od-grid">{quests.map(q =>
      <div key={q.id}><strong>{q.name}</strong> <span className="gold">+{q.reward} XP</span><Progress q={q} /></div>
    )}</div> : <span className="muted pick-quests">Choose up to {QUESTS_PER_WEEK} quests before Monday. <a className="button" href="#/odyssey">Pick quests</a></span>}
  </section>;
}

function countdown(ms: number) {
  const m = Math.ceil(ms / 60000);
  return Math.floor(m / 1440) + "d " + Math.floor(m / 60) % 24 + "h " + m % 60 + "m";
}

type Save = (action: () => Promise<unknown>) => void;
function Crest() {
  return <svg className="od-crest" viewBox="-100 -100 200 200" aria-hidden="true" fill="none" stroke="currentColor">
    <g className="od-orbit">
      <circle r="94" strokeWidth="4" strokeDasharray="32 12 18 3 6 3" />
      <circle r="87" strokeDasharray="1 4" strokeWidth="5" />
      <circle r="82" strokeDasharray="84 6 30 9" />
    </g>
    <circle r="77" opacity=".6" /><circle r="71" strokeDasharray="98 14" />
    <path strokeWidth="2" d="M0 -60 52 -30V30L0 60 -52 30V-30Z M0 -52 45 -26V26L0 52 -45 26V-26Z" />
    <path fill="currentColor" fillRule="evenodd" d="M0 -41 10 -10 34 0 10 10 0 41 -10 10 -34 0 -10 -10Z M0 -29V29L7 6 24 0 7 -6Z" />
    {[0,90,180,270].map(a => <path key={a} transform={"rotate(" + a + ")"} fill="currentColor" d="M-3 -86H3L0 -77Z" />)}
  </svg>;
}

/** The emblem's plates are separate drawings, so each can turn without repainting the rest. */
function Plate({ className, children }: { className?: string; children: ReactNode }) {
  return <svg viewBox="-104 -104 208 208" className={className} fill="none" stroke="currentColor">{children}</svg>;
}

const FACET_COUNT = 12;

function ProfileCrest({ level }: { level: number }) {
  // One new inset per level. The existing progression remains the source of truth.
  const facets = Math.min(FACET_COUNT, level);
  return <div aria-hidden="true" className="profile-crest">
    <Plate>
      <defs>
        <radialGradient id="crest-core">
          <stop stopColor="#143651" /><stop offset=".75" stopColor="#081521" /><stop offset="1" stopColor="#030b12" />
        </radialGradient>
      </defs>
      <circle r="99" fill="url(#crest-core)" stroke="#385060" />
      <circle r="96" stroke="#263b47" strokeWidth="5" />
      <circle r="87" pathLength="360" strokeWidth="3" strokeDasharray=".7 2.3" opacity=".8" />
      <circle r="74" strokeOpacity=".38" />
      {Array.from({ length: FACET_COUNT }, (_, i) => <path key={i} transform={`rotate(${i * 30 + 15})`}
        d="M-5 -69L0 -74L5 -69L0 -65Z" fill={i < facets ? "var(--xp)" : "var(--field)"}
        stroke={i < facets ? "var(--accent-bright)" : "var(--line-control)"} />)}
    </Plate>
    <Plate className="od-orbit">
      <circle r="96" pathLength="360" strokeWidth="4" strokeDasharray="20 2 2 21" />
      <circle r="91" pathLength="360" strokeWidth="1" strokeDasharray="54 4 24 8" />
    </Plate>
    <Plate className="od-counter">
      <circle r="82" pathLength="360" strokeDasharray="12 4 52 4" strokeWidth="1.5" />
      <circle r="78" pathLength="360" strokeDasharray="14 76" strokeWidth="3" stroke="#ffe9ab" />
    </Plate>
    <Plate className="crest-claws">
      {[0,90,180,270].map(a => <path key={a} transform={"rotate(" + a + ")"} d="M-4 -91H4L0 -84Z M0 -81V-71 M-13 -69.5Q0 -72.5 13 -69.5" fill="currentColor" />)}
    </Plate>
    <Plate className="crest-hex">
      <defs>
        <linearGradient id="crest-metal" x2="0" y2="1">
          <stop stopColor="#fff0ab" /><stop offset=".46" stopColor="#ffbe43" /><stop offset="1" stopColor="#e28a27" />
        </linearGradient>
      </defs>
      <path d="M0 -64L55 -32V32L0 64L-55 32V-32Z" stroke="url(#crest-metal)" strokeWidth="2.2" />
      <path d="M0 -56L48 -28V28L0 56L-48 28V-28Z" fill="#0b2032" strokeWidth="2.4" />
      <path d="M0 -54L46 -27L0 0L-46 -27Z" fill="var(--xp)" opacity=".13" stroke="none" />
      <path d="M-32 17L0 36L32 17M-32 -17L0 -36L32 -17" strokeOpacity=".45" />
      <path d="M0 -44L11 -11L35 0L11 11L0 44L-11 11L-35 0L-11 -11Z M0 -30V30L7 7L24 0L7 -7Z"
        fillRule="evenodd" fill="url(#crest-metal)" stroke="none" />
      <path d="M0 -42L-10 -10L-33 0H0Z" fill="#ffe09a" stroke="none" />
    </Plate>
  </div>;
}

function Profile({ prog }: { prog: Progression }) {
  const { level, into, cost } = prog.level;
  return <section className="panel od-profile">
    <i className="od-scan" aria-hidden="true" />
    <h2>Your profile</h2>
    <div className="od-identity">
      <ProfileCrest level={level} />
      <div><strong>Level {level}</strong>
        <div role="meter" aria-label="Level progress" aria-valuenow={into} aria-valuemin={0} aria-valuemax={cost}>
          <div className="charge" style={{ "--at": Math.min(1, into / cost) } as CSSProperties}>
            <Meter have={into} need={cost} /><span className="charge-tip" />
          </div>
        </div>
        <b><Count value={into}/> / {cost.toLocaleString("en-GB")} XP</b>
        <div>{(cost - into).toLocaleString("en-GB")} XP to level {level + 1}</div>
        <div className="od-facets">One diamond lights up per level until all {FACET_COUNT} are lit.</div>
      </div>
      <div className="od-life">
        <div className="od-line">Lifetime XP <b><Count value={prog.total}/></b></div>
        <a href="#/odyssey?tab=titles">Title · {prog.worn.name}</a>
      </div>
    </div>
  </section>;
}

type Gain = Progression["ledger"][number];
function activityNames(data: Data, prog: Progression) {
  const sessions = new Map(data.finished.map(s => [s.id, s]));
  for (const s of data.sessions) if (!s.discarded && s.state !== "finished") sessions.set(s.id, s);
  const quests = new Map(prog.quests.map(q => [q.id, q.name]));
  return (g: Gain) => {
    if (g.source === "focus") {
      const id = sessions.get(g.ref)?.activityId;
      return id && activity(id, data.activities.all)?.name || "Sanctuary";
    }
    if (g.source === "quest") return quests.get(g.ref) ?? "Quest bonus";
    return { plan: "Plan kept", paper: "Academy paper", athlete: "Athlete", todo: "To-do" }[g.source];
  };
}

function History({ prog, data, all = false }: { prog: Progression; data: Data; all?: boolean }) {
  const label = activityNames(data, prog);
  const totals = new Map<string, number>();
  for (const gain of prog.ledger) {
    const name = gain.source === "quest" ? "Quests" : label(gain);
    totals.set(name, (totals.get(name) ?? 0) + gain.xp);
  }
  const [limit, setLimit] = useState(30);
  const gains = prog.ledger.slice(-(all ? limit : 5)).reverse();
  return <div className="od-pair">
    <section className="panel"><h2>XP by activity</h2>
      {!totals.size && <><EmptyState>Finish a focus session to earn your first XP.</EmptyState><a className="od-action" href="#/sanctuary"><Icon name="sanctuary" />Open Sanctuary</a></>}
      {[...totals].sort((a,b) => b[1]-a[1]).map(([name,value]) =>
        <div key={name} className="od-line od-share">{name}<b>{value.toLocaleString("en-GB")} XP</b></div>)}
    </section>
    <section className="panel"><div className="panel-head"><h2>{all ? "XP history" : "Recent XP"}</h2>{!all && <a href="#/odyssey?tab=history">View all →</a>}</div>
      {!gains.length && <EmptyState>Your latest gains will appear here.</EmptyState>}
      {gains.map((g,i) => <details key={g.ref + "-" + i} className="od-line">
        <summary><b>+{g.xp} XP</b> {label(g)} · <span>{date(g.at)}</span></summary>
        <span>{time(g.at)} London · {g.source}</span>
      </details>)}
      {all && prog.ledger.length > limit && <button onClick={() => setLimit(limit + 30)}>Show earlier gains</button>}
    </section>
  </div>;
}

function Milestones({ prog, data, now }: { prog: Progression; data: Data; now: number }) {
  const today = dayKey(now);
  const exams = data.academy.exams.filter(e => e.day && e.day >= today).sort((a,b) => a.day!.localeCompare(b.day!));
  const earned = prog.achievements.filter(a => a.earnedAt !== null);
  const history = earned.map(a => ({ at: a.earnedAt!, name: a.name, url: badgesUrl + "&badge=" + encodeURIComponent(a.id) }));
  let sum = 0, level = 1, threshold = levelCost(1);
  for (const gain of prog.ledger) {
    sum += gain.xp;
    while (sum >= threshold) {
      history.push({ at: gain.at, name: "Reached level " + ++level, url: "#/odyssey?tab=history" });
      threshold += levelCost(level);
    }
  }
  const days = [...new Set(prog.ledger.filter(g => g.source === "focus").map(g => dayKey(g.at)))].reverse();
  return <>
    <div className="od-pair od-milestones">
      <div>
      <section className="panel"><div className="panel-head od-awards-head">
        <div><h2>Achievements</h2><span className="od-stat">{earned.length} of {prog.achievements.length} earned</span></div>
        <a className="od-action" href={badgesUrl} aria-label="View all achievements">View all →</a>
      </div>
        {[...earned, ...prog.achievements.filter(a => a.earnedAt === null)].slice(0,5).map(a =>
          <div className={"od-line od-" + a.group} key={a.id}><div>{a.name} · <span>{a.earnedAt === null ? "Locked" : date(a.earnedAt)}</span><br /><span>{a.description}</span></div></div>)}
      </section>
      <section className="panel"><h2>Active days</h2><p>{days.length} days with focus XP · Rest days cost no XP.</p>
        {!!days.length && <details><summary>View days</summary>{days.join(" · ")}</details>}
      </section>
      </div>
      <div>
      <section className="panel"><h2>Hall of fame</h2>
        {!history.length && <EmptyState>Your first unlock will appear here.</EmptyState>}
        {history.sort((a,b) => b.at-a.at).map(h => <div className="od-line" key={h.name}><span>{date(h.at)}</span><a href={h.url}>{h.name}</a></div>)}
      </section>
      <section className="panel"><div className="panel-head"><h2>Exam bosses</h2><a className="od-action" href="#/academy">Open Academy →</a></div>
        {!exams.length && <EmptyState>No upcoming exam dates.</EmptyState>}
        {exams.map(e => <div className="od-line" key={e.subject + e.component}><div>{SUBJECTS.find(s => s.id === e.subject)?.name} · {e.component}<br />
          <span>{daysText(daysBetween(today,e.day!))} · {date(Date.parse(e.day!))} {e.session}</span></div></div>)}
      </section>
      </div>
    </div>
  </>;
}

function Board({ prog, now, save, data }: { prog: Progression; now: number; save: Save; data: Data }) {
  const week = weekOf(now);
  const selected = current(prog, now);
  const full = selected.length >= QUESTS_PER_WEEK;
  const today = dayKey(now);
  const gains = prog.ledger.filter(g => dayKey(g.at) === today);
  const sources = new Map<Gain["source"], number>();
  for (const g of gains) sources.set(g.source, (sources.get(g.source) ?? 0) + g.xp);
  const names = { focus: "Sanctuary focus", plan: "Plans kept", quest: "Quest rewards", athlete: "Athlete", todo: "To-dos", paper: "Academy papers" };
  const total = gains.reduce((sum, g) => sum + g.xp, 0);
  return <>
    <Profile prog={prog} />
    <div className="od-pair">
      <section className="panel"><div className="panel-head"><h2>Today’s progress</h2><b className="od-stat">+{total.toLocaleString("en-GB")} XP</b></div>
        <p>Focus, plans and rewards credited today.</p>
        {!gains.length && <a className="od-action" href="#/sanctuary"><Icon name="sanctuary" />Start a focus session</a>}
        {[...sources].sort((a,b) => b[1]-a[1]).map(([source,xp]) => <div className="od-task" key={source}>
          <Crest /><div><div className="od-line">{names[source]}<b>+{xp} XP</b></div>
          <Meter have={xp} need={total || 1} /><small>{Math.round(xp * 100 / (total || 1))}% of today’s XP</small></div>
        </div>)}
      </section>
      <section className="panel"><div className="panel-head"><h2>Weekly quests</h2><span className="od-stat">{selected.length} / {QUESTS_PER_WEEK} accepted</span></div>
        <p>Resets Monday in {countdown(weekEnd(week) - now)} · Sweep +{SWEEP_XP} XP</p>
        {!selected.length && <EmptyState>Choose up to {QUESTS_PER_WEEK} from Monday’s suggestions below.</EmptyState>}
        {selected.map(q => <div className="od-task" key={q.id}><Crest /><div>
          {q.text}<Progress q={q} />
          {q.state === "active" && <QuestLink quest={q} />}
          <div className="od-line"><small>Reward +{q.reward} XP</small>
            {q.state === "active" && <button className="link" onClick={() => save(() => dropQuest(db, q.id))}>Drop quest</button>}
          </div>
        </div></div>)}
      </section>
    </div>
    <details className="panel od-offers" open={!full}>
      <summary className="od-kicker">Monday’s suggestions · {prog.offers.length}</summary>
      <div className="od-pair">{prog.offers.map(q => <article key={q.kind}>
        <div><strong>{q.name}</strong> <small>+{q.reward} XP</small><p>{q.text}</p></div>
        <button aria-description={q.name} title={full ? "Quest board full" : "Accept " + q.name} disabled={full} onClick={() => save(async () => {
        const at = Date.now();
        const fresh = calculate(await readData(), at);
        const offer = fresh.offers.find(o => o.kind === q.kind && o.week === week);
        if (offer && current(fresh, at).length < QUESTS_PER_WEEK) await acceptQuest(db, offer, at);
      })}>{full ? "Board full" : "Accept quest"}</button>
      </article>)}</div>
    </details>
    <History prog={prog} data={data} />
    <Milestones prog={prog} data={data} now={now} />
  </>;
}

function AwardFilter({ value, change }: { value: string; change: (value: string) => void }) {
  return <label className="award-filter">Show
    <select value={value} onChange={e => change(e.target.value)}>
      <option value="all">All</option><option value="earned">Earned</option>
      <option value="progress">In progress</option><option value="locked">Locked</option>
    </select>
  </label>;
}

function matchesAward(item: TitleStatus | AchievementStatus, filter: string) {
  if (filter === "earned") return item.earnedAt !== null;
  if (filter === "locked") return item.earnedAt === null;
  if (filter === "progress") return item.earnedAt === null && !!item.progress && item.progress.have > 0;
  return true;
}

function QuestLink({ quest }: { quest: QuestStatus }) {
  if (["papers", "mistakes", "weakspot", "subjects"].includes(quest.kind)) return <a className="od-action" href="#/academy">Open Academy →</a>;
  if (quest.kind === "plans") return <a className="od-action" href="#/chronos">Open Chronos →</a>;
  if (["workout", "morning", "night", "match", "test"].includes(quest.kind)) return <a className="od-action" href="#/athlete">Open Athlete →</a>;
  const practice = quest.kind === "chess" || quest.kind === "piano";
  return <a className="od-action" href={practice ? "#/sanctuary?activity=" + encodeURIComponent(PRACTICE_ACTIVITY[quest.kind as "chess" | "piano"]) : "#/sanctuary"}>Open Sanctuary →</a>;
}

function Titles({ prog, save, automatic }: { prog: Progression; save: Save; automatic: boolean }) {
  const [filter, setFilter] = useState("all");
  const visible = prog.titles.filter(t => matchesAward(t, filter));
  function group(name: string, list: TitleStatus[]) {
    if (!list.length) return null;
    return <section key={name}><h2>{name}</h2><div className="od-grid">{list.map(t => {
      const worn = prog.worn.id === t.id;
      return <article key={t.id} className={t.earnedAt !== null ? "lit" : "locked"}>
        <div className="od-title-art"><Insignia id={t.id} /><h3>{t.name}</h3></div><p>{t.description}</p>
        {t.earnedAt !== null ? <button disabled={worn && !automatic} onClick={() => save(() => wearTitle(db, t.id))}>
          {worn ? automatic ? "Pin current title" : "Equipped" : "Wear title"}
        </button> : <span className="od-lock">Locked</span>}
      </article>;
    })}</div></section>;
  }
  const by = (key: TitleStatus["group"]) => visible.filter(t => t.group === key);
  return <>
    <div className="panel od-week"><h2>Under your level</h2><div className="od-reset"><strong>{prog.worn.name}</strong></div>
      <p>{automatic ? "Your title updates as you level up. Pin a title to keep it." : "Your title stays pinned until you change it."}</p>
      <button disabled={automatic} onClick={() => save(() => wearTitle(db, null))}>{automatic ? "Following level path" : "Use automatic level title"}</button>
    </div>
    <AwardFilter value={filter} change={setFilter} />
    {!visible.length && <EmptyState>No titles match this filter.</EmptyState>}
    {group("Level path", by("level"))}
    {SUBJECTS.map(s => group("Results · " + s.name, by("result").filter(t => t.id.startsWith("result:" + s.id + ":"))))}
    {group("Results · All subjects", by("result").filter(t => t.id === "result:flawless"))}
    {group("Focus hours", by("focus"))}
    {group("Conqueror", by("topic"))}
    {group("Athlete", by("athlete"))}
  </>;
}

const date = (at: number) => british(new Date(at), { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
const time = (at: number) => british(new Date(at), { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
const badgesUrl = "#/odyssey?tab=achievements";

function Evidence({ item, data, prog }: { item: AchievementStatus; data: Data; prog: Progression }) {
  const at = item.earnedAt!;
  const session = data.finished.find(s => item.ref ? s.id === item.ref :
    (item.group === "focus" || item.group === "practice") &&
    s.events[0]!.at <= at && s.events[s.events.length - 1]!.at >= at);
  const event = data.athlete.events.find(e => item.ref ? e.id === item.ref : item.group === "athlete" && e.at === at);
  const quests = prog.quests.filter(q => q.completedAt === at);
  // Paper achievements are dated by when the paper was first fully logged, not its latest edit.
  const attempt = data.academy.attempts.find(a => {
    if (item.ref) return a.id === item.ref;
    const p = item.group === "academy" && data.academy.papers.find(p => p.id === a.paperId);
    return !!p && loggedAt(p, a) === at;
  });
  const paper = data.academy.papers.find(p => p.id === attempt?.paperId);
  const gains = prog.ledger.filter(g => item.ref ? g.ref === item.ref : g.at === at);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { ref.current?.focus(); }, [item.id]);
  return <section className="panel od-week" ref={ref} tabIndex={-1}>
    <div className="panel-head"><h2>{item.name}</h2><a href={badgesUrl}>Close</a></div>
    <strong>{date(at)} · {time(at)} London</strong>
    <p>{item.description}</p>
    {session && <p>Focus session · {time(session.events[0]!.at)} – {time(session.events[session.events.length - 1]!.at)}</p>}
    {paper && attempt && <p>{paperName(paper)} · {attempt.condition} · {Object.keys(attempt.marks).length} parts logged</p>}
    {event && <p>Athlete · {event.kind} · {time(event.at)}</p>}
    {quests.map(q => <p key={q.id}>{q.name} · {q.text}</p>)}
    {item.progress && <p>Current progress · {item.progress.have} / {item.progress.need}</p>}
    {gains.map((g, i) => <div className="od-stat" key={i}>{g.source} · +{g.xp} XP</div>)}
  </section>;
}

function Badges({ prog, data, badge }: { prog: Progression; data: Data; badge: string | null }) {
  const [filter, setFilter] = useState("all");
  const all = prog.achievements;
  const visible = all.filter(a => matchesAward(a, filter));
  const selected = all.find(a => a.id === badge && a.earnedAt !== null);
  return <>
    {selected && <Evidence item={selected} data={data} prog={prog} />}
    <h2>Achievements · {all.filter(a => a.earnedAt !== null).length} / {all.length}</h2>
    <AwardFilter value={filter} change={setFilter} />
    {!visible.length && <EmptyState>No achievements match this filter.</EmptyState>}
    <div className="od-grid">{visible.map(a => <article key={a.id} className={a.earnedAt === null ? "locked" : "lit"}>
      <div className="od-emblem"><Insignia id={a.id} /><span>{a.group}</span></div>
      <h3>{a.name}</h3><p>{a.description}</p>
      {a.earnedAt === null ? <span className="od-lock">Locked {a.progress && "· " + a.progress.have + " / " + a.progress.need}</span>
        : <a href={badgesUrl + "&badge=" + encodeURIComponent(a.id)}>Earned {date(a.earnedAt)} →</a>}
    </article>)}</div>
  </>;
}

// Stay mounted between modules so ending a session can celebrate without visiting Odyssey.
function Unlocks({ prog }: { prog: Progression }) {
  const last = useRef(prog);
  const [queue, setQueue] = useState<{ label: string; title: string; href: string; art?: string }[]>([]);
  const [gain,setGain]=useState<{at:number; amount:number}>();
  const head = queue[0];
  useEffect(() => { if (head) playReward(); }, [head]);
  useEffect(() => { if (gain) playReward(); }, [gain]);
  useEffect(() => {
    const previous = last.current;
    last.current = prog;
    if (previous === prog) return;
    const fresh = freshUnlocks(previous, prog, Date.now());
    const next: typeof queue = fresh.achievements.map(a => ({
      art:a.id,
      label: "Achievement unlocked", title: a.name, href: badgesUrl + "&badge=" + encodeURIComponent(a.id),
    }));
    const since=Date.now()-FRESH_UNLOCK_MS;
    for(const t of prog.titles){
      if(t.earnedAt!==null && t.earnedAt>=since && previous.titles.some(old=>old.id===t.id && old.earnedAt===null)){
        next.push({label:"Title unlocked",title:t.name,art:t.id,href:"#/odyssey?tab=titles"});
      }
    }
    const at=prog.ledger[prog.ledger.length-1]?.at;
    if(at && at>=since && prog.total>previous.total && !next.length && fresh.levelUpAt===null){
      setGain({at,amount:prog.total-previous.total});
    }
    if (fresh.levelUpAt !== null) {
      next.unshift({ label: "Level up · " + time(fresh.levelUpAt), title: "Level " + prog.level.level + " · +" + (prog.total - previous.total) + " XP", href: "#/odyssey?tab=titles" });
    }
    if (next.length) setQueue(q => [...q, ...next]);
  }, [prog]);
  useEffect(() => {
    if (!head) return;
    const timer = setTimeout(() => setQueue(q => q.slice(1)), 5500);
    return () => clearTimeout(timer);
  }, [head]);
  useEffect(()=>{
    if(!gain)return;
    const timeout=setTimeout(()=>setGain(undefined),1450);
    return ()=>clearTimeout(timeout);
  },[gain]);
  return <div role="status" className="od-unlocks">
    {gain && !head && <div key={gain.at} className="hud-gain">+{gain.amount} XP</div>}
    {head && <div key={head.label+head.title} className="hud-award" aria-hidden="true">
      <div className="award-medallion">
        {head.art ? <Insignia id={head.art}/> : <Crest />}
      </div>
      <small>{head.label}</small><strong>{head.title}</strong>
    </div>}
    {head && <div key={head.title} className="od-toast">
    <Icon name="odyssey" /><a href={head.href} onClick={e => { e.preventDefault(); location.hash = head.href; setQueue([]); }}><span className="od-kicker">{head.label}</span>{head.title}</a>
    <button aria-label="Dismiss unlock" onClick={() => setQueue(q => q.slice(1))}>×</button>
  </div>}</div>;
}

export function Odyssey({ visible }: { visible: boolean }) {
  const [data, setData] = useState<Data>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [hash, setHash] = useState(location.hash);
  const now = useNow(10000);
  const tick = data && currentSession(data.sessions, data.me, now) ? Math.floor(now / 60_000) : new Date(now).toDateString() + weekOf(now);
  const prog = useMemo(() => data && calculate(data, Date.now()), [data, tick]);
  useEffect(() => {
    const onHash = () => setHash(location.hash);
    window.addEventListener("hashchange", onHash);
    const sub = liveQuery(readData).subscribe({ next: setData, error: () => setFailed(true) });
    return () => { sub.unsubscribe(); window.removeEventListener("hashchange", onHash); };
  }, []);
  const save: Save = async action => {
    if (busy) return;
    setBusy(true);
    setError("");
    try { await action(); sync.soon(); }
    catch { setError("Couldn’t save your choice. Please try again."); }
    finally { setBusy(false); }
  };
  if (failed) return visible ? <p role="alert">Couldn’t read progress. Reload to try again.</p> : null;
  if (!prog || !data) return visible ? <Loading /> : null;
  const params = new URLSearchParams(hash.split("?")[1]);
  const tab = params.get("tab") || "quests";
  return <>
    <Unlocks prog={prog} />
    {visible && <div className="odyssey">
      <nav aria-label="Odyssey" data-tab={tab}>{["Quest board", "Titles", "Achievements", "XP history"].map((label, i) => {
        const key = i === 3 ? "history" : i ? label.toLowerCase() : "quests";
        return <a key={key} href={"#/odyssey?tab=" + key} aria-current={key === tab ? "page" : undefined}>{label}</a>;
      })}</nav>
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy}>
        {tab === "titles" ? <Titles prog={prog} save={save} automatic={data.choices.worn === null} />
          : tab === "achievements" ? <Badges prog={prog} data={data} badge={params.get("badge")} />
          : tab === "history" ? <History prog={prog} data={data} all />
          : <Board data={data} prog={prog} now={now} save={save} />}
      </fieldset>
    </div>}
  </>;
}
