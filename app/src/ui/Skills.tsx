/**
 * Skills: piano, chess, electronics, public speaking and philosophy, to ChatGPT's design
 * (D-082). Which page is open is in the address (#/skills?skill=piano&view=plan),
 * so Back works and other modules can link straight in.
 */
import { liveQuery } from "dexie";
import { useCallback, useEffect, useState } from "react";
import { addDays, mondayOf, type ActivityList } from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";
import { levelOf, practiceRows, skillActivity, SKILL_INFO, SKILLS, skillTrack, weekMs, type PracticeRow, type Skill } from "../../../shared/src/skills";
import { armAlerts } from "../alerts";
import { loadActivities } from "../db/chronos";
import { loadSkills, startPractice, type SkillStore } from "../db/skills";
import { loadSessions, type SessionView } from "../db/timer";
import { deviceId, getMeta, setMeta } from "../db/write";
import { db, sync, useNow } from "../state";
import { duration } from "./format";
import { useNamePage } from "./pageTitle";
import { Loading } from "./Shell";
import { ChessPage } from "./SkillsChess";
import { ElectronicsPage } from "./SkillsElectronics";
import { Art, hrefs, monthDay, taskOf, type Sk } from "./SkillsParts";
import { PhilosophyPage } from "./SkillsPhilosophy";
import { PianoPage } from "./SkillsPiano";
import { PlanPage } from "./SkillsPlan";
import { PracticePage } from "./SkillsPractice";
import { useChessReading } from "./chessReading";
import { NotebookPage } from "./SkillsNotebook";
import { SpeakingPage } from "./SkillsSpeaking";
import { useStillHere } from "./stillHere";
import "./Skills.css";

const MINUTES = "skills.minutes";
interface Read extends SkillStore { rows: PracticeRow[]; open: SessionView | null; activities: ActivityList; minutes: Partial<Record<Skill, number>> }

async function read(me: string): Promise<Read> {
  const [store, { sessions }, activities, minutes] = await Promise.all([loadSkills(db), loadSessions(db), loadActivities(db), getMeta<Read["minutes"]>(db, MINUTES)]);
  return {
    ...store, activities, minutes: minutes ?? {},
    rows: practiceRows(sessions.filter((s) => s.state === "finished" && !s.discarded), store.about, activities.all),
    open: sessions.find((s) => s.deviceId === me && s.state !== "finished" && !s.discarded) ?? null,
  };
}

function useQuery(): URLSearchParams {
  const now = () => new URLSearchParams(location.hash.split("?")[1] ?? "");
  const [q, setQ] = useState(now);
  useEffect(() => {
    const on = () => { if (location.hash.startsWith("#/skills")) { setQ(now()); window.scrollTo(0, 0); } };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return q;
}

const PAGES = { piano: PianoPage, chess: ChessPage, electronics: ElectronicsPage, speaking: SpeakingPage, philosophy: PhilosophyPage };

export default function Skills() {
  const q = useQuery();
  const [data, setData] = useState<Read>();
  const [error, setError] = useState("");
  const today = dayKey(useNow(60_000));

  useEffect(() => {
    // Asked for first: it is made on first use, and a live query may only read.
    let sub: { unsubscribe(): void } | undefined, live = true;
    void deviceId(db).then((me) => {
      if (live) sub = liveQuery(() => read(me)).subscribe({ next: setData, error: () => setError("Could not read your practice. Reload to try again.") });
    });
    return () => { live = false; sub?.unsubscribe(); };
  }, []);
  useStillHere(data?.open);
  const chess = useChessReading(data?.account);

  const run = useCallback(async (work: () => Promise<unknown>) => {
    setError("");
    try { await work(); sync.soon(); return true; } catch (err) { setError(err instanceof Error ? err.message : String(err)); return false; }
  }, []);

  if (!data) return error ? <p role="alert" className="error">{error}</p> : <Loading />;
  const minutesFor = (s: Skill) => data.minutes[s] ?? SKILL_INFO[s].minutes;
  const sk: Sk = {
    ...data, chess, today, run, minutesFor,
    setMinutes: (s, n) => void run(() => setMeta(db, MINUTES, { ...data.minutes, [s]: n })),
    start: (s, minutes = minutesFor(s)) => {
      const at = Date.now();
      if (data.open) { location.hash = hrefs.practice(s); return; }
      armAlerts(true);
      const { track, index } = taskOf(data.tracks, s, today);
      void run(() => startPractice(db, { skill: s, track: track?.id ?? null, step: track ? index : null }, skillActivity(data.activities.active, s), minutes, at))
        .then((ok) => { if (ok) location.hash = hrefs.practice(s); });
    },
  };
  const skill = SKILLS.find((s) => s === q.get("skill"));
  const Page = skill && PAGES[skill];

  return (
    <div className="skills" data-skill={skill}>
      {error && <p className="error" role="alert">{error}</p>}
      {!skill || !Page ? <Home sk={sk} />
        : q.get("view") === "plan" ? <PlanPage key={`${skill} ${q.get("step")}`} sk={sk} skill={skill} step={Number(q.get("step")) || null} />
        : q.get("view") === "practice" ? <PracticePage key={skill} sk={sk} skill={skill} done={q.get("done")} />
        : q.get("view") === "notes" ? <NotebookPage key={skill} sk={sk} skill={skill} q={q} />
        : <Page key={skill} sk={sk} q={q} />}
    </div>
  );
}

const OPEN: Record<Skill, string> = { piano: "Open piano", chess: "Open chess", electronics: "Open electronics", speaking: "Open public speaking", philosophy: "Open philosophy" };

function Home({ sk }: { sk: Sk }) {
  useNamePage(null);
  const monday = mondayOf(sk.today);
  const total = weekMs(sk.rows, monday);
  return <>
    <div className="sk-bar"><span className="mono">{monthDay(monday)} to {monthDay(addDays(monday, 6))}</span><a className="button" href="#/chronos">Open Chronos plan</a></div>
    <div className="sk-home">{SKILLS.map((s) => {
      const { track, now, task } = taskOf(sk.tracks, s, sk.today);
      const mine = sk.rows.filter((r) => r.skill === s);
      const level = track && levelOf(track, sk.today);
      const state = !track ? "No plan yet" : level!.complete ? "Complete" : `Level ${String(level!.level).padStart(2, "0")}`;
      return (
        <article key={s} className="panel sk-card" data-skill={s} aria-labelledby={`sk-${s}`}>
          <div className="sk-card-top">
            <div>
              <p className="sk-cap">{state}</p>
              <h3 id={`sk-${s}`}><a href={hrefs.skill(s)}>{SKILL_INFO[s].name}</a></h3>
              <p className="sk-week"><strong>{duration(weekMs(mine, monday))}</strong> this week</p>
              {level && <>
                <div className="sk-steps" aria-hidden="true">{track.passedAt.map((p, i) => <i key={i} data-on={p !== null || undefined} data-now={i === level.level - 1 || undefined} />)}</div>
                <p className="muted">{level.passed} of {level.of} tests passed</p>
              </>}
            </div>
            <Art skill={s} />
          </div>
          <div className="sk-card-next">
            <div><p className="sk-cap">{now?.state === "before" ? `First practice · plan starts ${monthDay(track!.start)}` : mine.length ? "Next practice" : "First practice"}</p><p>{task}</p></div>
            <div className="acts">{!track && <a className="button" aria-description={SKILL_INFO[s].name} href={hrefs.plan(s)}>Set up plan</a>}<a className="button sk-open" href={hrefs.skill(s)}>{OPEN[s]}</a></div>
          </div>
        </article>
      );
    })}</div>
    <p className={total ? "sk-foot mono" : "empty-state mono"}>{total ? `${duration(total)} practised this week` : "No practice yet this week"}</p>
  </>;
}
