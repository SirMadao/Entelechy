import { loadAthlete } from "../db/athlete";
import { paperName } from "../../../shared/src/academy/papers";
import { liveQuery } from "dexie";
import { useEffect, useMemo, useRef, useState } from "react";
import { SUBJECTS } from "../../../shared/src/academy/subjects";
import {
  freshUnlocks, loggedAt, progression, QUESTS_PER_WEEK, SWEEP_XP, weekOf, weekEnd,
  type Progression, type QuestStatus, type AchievementStatus, type TitleStatus,
} from "../../../shared/src/progression";
import { liveSession } from "../../../shared/src/xp";
import { loadAcademy } from "../db/academy";
import { loadBlocks } from "../db/chronos";
import { acceptQuest, dropQuest, loadProgressionChoices, wearTitle } from "../db/progression";
import { loadSessions } from "../db/timer";
import { db, sync, useNow } from "../state";
import { Icon } from "./Icon";
import { Loading } from "./Shell";
import "../styles/odyssey.css";

async function readData() {
  const [{ sessions }, academy, blocks, choices, athlete] = await Promise.all([
    loadSessions(db), loadAcademy(db), loadBlocks(db), loadProgressionChoices(db), loadAthlete(db),
  ]);
  const open = sessions.find(s => !s.discarded && s.state !== "finished");
  const finished = sessions.filter(s => !s.discarded && s.state === "finished");
  return { open, finished, academy, blocks, choices, athlete };
}
type Data = Awaited<ReturnType<typeof readData>>;

function calculate(data: Data, now: number) {
  const { open, finished, academy, blocks, choices } = data;
  const live = open && liveSession(open, now);
  return progression({
    sessions: live ? [...finished, live] : finished, papers: academy.papers,
    attempts: academy.attempts, exams: academy.exams, blocks, athlete: data.athlete.events, ...choices, now,
  });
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
    <div className="panel-head"><h2>This week’s quests</h2><a href="#/odyssey">Odyssey →</a></div>
    {quests.length ? <div className="od-grid">{quests.map(q =>
      <div key={q.id}><strong>{q.name}</strong> <span className="gold">+{q.reward} XP</span><Progress q={q} /></div>
    )}</div> : <span className="muted">Choose up to {QUESTS_PER_WEEK} quests before Monday.</span>}
  </section>;
}

function countdown(ms: number) {
  const m = Math.ceil(ms / 60000);
  return Math.floor(m / 1440) + "d " + Math.floor(m / 60) % 24 + "h " + m % 60 + "m";
}

type Save = (action: () => Promise<unknown>) => void;
function Board({ prog, now, save }: { prog: Progression; now: number; save: Save }) {
  const week = weekOf(now);
  const selected = current(prog, now);
  const full = selected.length >= QUESTS_PER_WEEK;
  return <>
    <section className="panel od-week">
      <div className="panel-head"><h2>Weekly quests</h2><span className="od-stat">{selected.length} / {QUESTS_PER_WEEK} accepted</span></div>
      <div className="od-reset"><strong>{countdown(weekEnd(week) - now)}</strong> until Monday’s reset</div>
      <p>Complete all {QUESTS_PER_WEEK} for an extra <b className="gold">+{SWEEP_XP} XP</b>. Drop unfinished quests to free a slot.</p>
      <div className="od-grid">{selected.map(q => <article className="lit" key={q.id}>
        <div className="od-kicker">+{q.reward} XP</div><h3>{q.name}</h3><p>{q.text}</p>
        <Progress q={q} />
        {q.state === "active" && <button onClick={() => save(() => dropQuest(db, q.id))}>Drop quest</button>}
      </article>)}</div>
    </section>
    <h2>Monday’s suggestions</h2>
    <div className="od-grid">{prog.offers.map(q => <article key={q.kind}>
      <div className="od-kicker">+{q.reward} XP</div><h3>{q.name}</h3><p>{q.text}</p>
      <button disabled={full} onClick={() => save(async () => {
        const at = Date.now();
        const fresh = calculate(await readData(), at);
        const offer = fresh.offers.find(o => o.kind === q.kind && o.week === week);
        if (offer && current(fresh, at).length < QUESTS_PER_WEEK) await acceptQuest(db, offer, at);
      })}>{full ? "Board full" : "Accept quest"}</button>
    </article>)}</div>
  </>;
}

function Titles({ prog, save, automatic }: { prog: Progression; save: Save; automatic: boolean }) {
  function group(name: string, list: TitleStatus[]) {
    if (!list.length) return null;
    return <section key={name}><h2>{name}</h2><div className="od-grid">{list.map(t => {
      const worn = prog.worn.id === t.id;
      return <article key={t.id} className={t.earnedAt !== null ? "lit" : "locked"}>
        <h3>{t.name}</h3><p>{t.description}</p>
        {t.earnedAt !== null ? <button disabled={worn && !automatic} onClick={() => save(() => wearTitle(db, t.id))}>
          {worn ? automatic ? "Pin current title" : "Equipped" : "Wear title"}
        </button> : <span className="od-lock">Locked</span>}
      </article>;
    })}</div></section>;
  }
  const by = (key: TitleStatus["group"]) => prog.titles.filter(t => t.group === key);
  return <>
    <div className="panel od-week"><h2>Under your level</h2><div className="od-reset"><strong>{prog.worn.name}</strong></div>
      <button disabled={automatic} onClick={() => save(() => wearTitle(db, null))}>{automatic ? "Following level path" : "Use automatic level title"}</button>
    </div>
    {group("Level path", by("level"))}
    {SUBJECTS.map(s => group("Results · " + s.name, by("result").filter(t => t.id.startsWith("result:" + s.id + ":"))))}
    {group("Results · All subjects", by("result").filter(t => t.id === "result:flawless"))}
    {group("Focus hours", by("focus"))}
    {group("Conqueror", by("topic"))}
  </>;
}

const badgeIcons = { focus: "sanctuary", academy: "academy", planning: "chronos", progression: "odyssey", practice: "practice", athlete: "practice" } as const;
const date = (at: number) => new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
const time = (at: number) => new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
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
  const all = prog.achievements;
  const selected = all.find(a => a.id === badge && a.earnedAt !== null);
  return <>
    {selected && <Evidence item={selected} data={data} prog={prog} />}
    <h2>Achievements · {all.filter(a => a.earnedAt !== null).length} / {all.length}</h2>
    <div className="od-grid">{all.map(a => <article key={a.id} className={a.earnedAt === null ? "locked" : "lit"}>
      <div className="od-emblem"><Icon name={badgeIcons[a.group]} /><span>{a.group}</span></div>
      <h3>{a.name}</h3><p>{a.description}</p>
      {a.earnedAt === null ? <span className="od-lock">Locked {a.progress && "· " + a.progress.have + " / " + a.progress.need}</span>
        : <a href={badgesUrl + "&badge=" + encodeURIComponent(a.id)}>Earned {date(a.earnedAt)} →</a>}
    </article>)}</div>
  </>;
}

// Stay mounted between modules so ending a session can celebrate without visiting Odyssey.
function Unlocks({ prog }: { prog: Progression }) {
  const last = useRef(prog);
  const [queue, setQueue] = useState<{ label: string; title: string; href: string }[]>([]);
  const head = queue[0];
  useEffect(() => {
    const previous = last.current;
    last.current = prog;
    if (previous === prog) return;
    const fresh = freshUnlocks(previous, prog, Date.now());
    const next = fresh.achievements.map(a => ({
      label: "Achievement unlocked", title: a.name, href: badgesUrl + "&badge=" + encodeURIComponent(a.id),
    }));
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
  return <div role="status" className="od-unlocks">{head && <div key={head.title} className="od-toast">
    <Icon name="odyssey" /><a href={head.href} onClick={() => setQueue([])}><span className="od-kicker">{head.label}</span>{head.title}</a>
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
  const tick = data?.open ? now : new Date(now).toDateString() + weekOf(now);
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
      <nav aria-label="Odyssey">{["Quest board", "Titles", "Achievements"].map((label, i) => {
        const key = i ? label.toLowerCase() : "quests";
        return <a key={key} href={"#/odyssey?tab=" + key} aria-current={key === tab ? "page" : undefined}>{label}</a>;
      })}</nav>
      {error && <p role="alert">{error}</p>}
      <fieldset disabled={busy}>
        {tab === "titles" ? <Titles prog={prog} save={save} automatic={data.choices.worn === null} />
          : tab === "achievements" ? <Badges prog={prog} data={data} badge={params.get("badge")} />
          : <Board prog={prog} now={now} save={save} />}
      </fieldset>
    </div>}
  </>;
}
