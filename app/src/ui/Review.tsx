/**
 * The detail of the weekly review: the week's revision, training, streaks and
 * what slipped, for Dan's Sunday review. Everything is worked out in
 * shared/src/review.ts from records the app already keeps; Observatory shows
 * it under what went well and next week's plan.
 */
import { useMemo } from "react";
import { progression } from "../../../shared/src/progression";
import { weekReview, type DayMark, type SlipArea, type WeekReview } from "../../../shared/src/review";
import { liveSession } from "../../../shared/src/xp";
import { loadAcademy } from "../db/academy";
import { loadAthlete } from "../db/athlete";
import { loadActivities, loadBlocks } from "../db/chronos";
import { loadProgressionChoices } from "../db/progression";
import { loadSessions } from "../db/timer";
import { loadTodos } from "../db/todos";
import { savedMode } from "../planMode";
import { db } from "../state";
import { duration } from "./format";
import "./Review.css";

export const loadReview = async () => {
  const [timer, blocks, activities, academy, choices, athlete, todos] = await Promise.all([
    loadSessions(db), loadBlocks(db), loadActivities(db), loadAcademy(db), loadProgressionChoices(db), loadAthlete(db), loadTodos(db),
  ]);
  return { sessions: timer.sessions.filter((s) => !s.discarded), blocks, activities, academy, choices, athlete, todos };
};
export type ReviewData = Awaited<ReturnType<typeof loadReview>>;

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const MARK: Record<DayMark, { sign: string; text: string }> = {
  done: { sign: "✓", text: "done" },
  missed: { sign: "×", text: "not logged" },
  open: { sign: "·", text: "still to come" },
  none: { sign: "–", text: "nothing planned" },
};
const AREA: Record<SlipArea, { name: string; href: string }> = {
  study: { name: "Revision", href: "#/chronos" },
  practice: { name: "Practice", href: "#/chronos" },
  training: { name: "Athlete", href: "#/athlete" },
  todo: { name: "To-do", href: "#/chronos" },
  quest: { name: "Quest", href: "#/odyssey" },
};

function Marks({ days }: { days: { name: string; mark: DayMark; title?: string }[] }) {
  return (
    <ol className="rv-marks">
      {days.map((d) => (
        <li key={d.name} data-mark={d.mark} title={d.title}>
          <span className="cap">{d.name}</span>
          <b aria-hidden="true">{MARK[d.mark].sign}</b>
          <span className="sr-only">{d.title ? `${d.title}, ` : ""}{MARK[d.mark].text}</span>
        </li>
      ))}
    </ol>
  );
}

function compared(r: WeekReview): string {
  const diff = Math.floor(r.focus.ms / 60_000) - Math.floor(r.focus.beforeMs / 60_000);
  const than = r.current ? "this time last week" : "the week before";
  if (diff === 0) return `The same as ${than}`;
  return `${duration(Math.abs(diff) * 60_000)} ${diff > 0 ? "more" : "less"} than ${than}`;
}

function Week({ r }: { r: WeekReview }) {
  const top = Math.max(3_600_000, ...r.days.map((d) => d.studyMs + d.practiceMs));
  const names = r.days.map((d) => d.name);
  return (
    <>
      <section className="panel rv-summary" aria-label="The week in numbers">
        <div><div className="cap">Focus</div><strong className="cyan" data-testid="review-focus">{duration(r.focus.ms)}</strong><small>{compared(r)}</small></div>
        <div><div className="cap">Planned blocks</div><strong data-testid="review-plan">{r.plan.due ? `${r.plan.done} of ${r.plan.due}` : "None"}</strong><small>{r.plan.due ? "done, revision and practice" : "None due yet"}</small></div>
        <div><div className="cap">Training days</div><strong data-testid="review-training">{r.training.due ? `${r.training.done} of ${r.training.due}` : "None"}</strong><small>{r.training.due ? "logged from your plan" : "None due yet"}</small></div>
        <div><div className="cap">XP</div><strong className="gold">+{r.xp.gained.toLocaleString("en-GB")}</strong><small>{r.xp.levelAfter > r.xp.levelBefore ? `Level ${r.xp.levelBefore} to ${r.xp.levelAfter}` : `Level ${r.xp.levelAfter}`}</small></div>
      </section>

      <div className="rv-grid">
        <div>
        <section className="panel" aria-labelledby="rv-focus">
          <div className="panel-head"><h2 id="rv-focus">Revision and practice</h2><span className="mono">{plural(r.focus.activeDays, "day")} with focus</span></div>
          <ol className="rv-bars">
            {r.days.map((d) => {
              const ms = d.studyMs + d.practiceMs;
              return (
                <li key={d.day}>
                  <span className="mono">{d.future ? "–" : ms ? duration(ms) : "0m"}</span>
                  <div className="rv-column" aria-hidden="true">
                    <i className="practice" style={{ height: `${(100 * d.practiceMs) / top}%` }} />
                    <i style={{ height: `${(100 * d.studyMs) / top}%` }} />
                  </div>
                  <strong>{d.name}</strong>
                </li>
              );
            })}
          </ol>
          <p className="mono rv-key"><i />Study {duration(r.focus.studyMs)}<i className="practice" />Practice {duration(r.focus.practiceMs)}</p>
          {r.focus.otherMs >= 60_000 && <p className="muted">{duration(r.focus.otherMs)} more on the timer for gym, reading and other activities. Cockpit’s total includes it.</p>}
          {r.focus.byActivity.length > 0 && (
            <ul className="rv-list">
              {r.focus.byActivity.map((a) => <li key={a.name}><span><i className="rv-dot" style={{ backgroundColor: a.colour }} />{a.name}</span><span className="mono">{duration(a.ms)}</span></li>)}
            </ul>
          )}
          <h3>Topics and papers</h3>
          {r.topics.length + r.papers.length === 0 ? <p className="muted">No topics ticked or papers marked this week.</p> : (
            <ul className="rv-list">
              {r.papers.map((p, i) => <li key={`${p.name}${i}`}><span>{p.name}</span><span className="mono">{p.scored}/{p.available} · {Math.round((100 * p.scored) / p.available)}%</span></li>)}
              {r.topics.map((t) => <li key={t.subject}><span>{t.subject}<small>{t.titles.join(", ")}</small></span><span className="mono">{plural(t.titles.length, "topic")}</span></li>)}
            </ul>
          )}
        </section>

        <section className="panel" aria-labelledby="rv-training">
          <div className="panel-head"><h2 id="rv-training">Workouts</h2><span className="mono">{plural(r.workoutStreak.current, "week")} in a row</span></div>
          <Marks days={r.training.days} />
          {r.training.workouts.length === 0 ? <p className="muted">No workouts logged this week.</p> : (
            <ul className="rv-list">
              {r.training.workouts.map((w, i) => <li key={i}><span>{w.title}</span><span className="mono">{w.day}{w.minutes ? ` · ${w.minutes} min` : ""}</span></li>)}
            </ul>
          )}
        </section>
        </div>
        <div>
        <section className="panel rv-slipped" aria-labelledby="rv-slipped">
          <div className="panel-head"><h2 id="rv-slipped">{r.current ? "Slipped or still open" : "What slipped"}</h2><span className="mono" data-testid="review-slipped">{r.slipped.length}</span></div>
          {r.slipped.length === 0 ? <p className="muted">Nothing slipped{r.current ? " so far" : ""}.</p> : (
            <ul>
              {r.slipped.map((s, i) => (
                <li key={i}><a href={AREA[s.area].href}><span className="cap">{AREA[s.area].name}</span><strong>{s.title}</strong><small>{s.detail}</small></a></li>
              ))}
            </ul>
          )}
          <p className="muted rv-note">Blocks count as done when the timer ran for 80% of them, so work without the timer shows here too.</p>
        </section>

        <section className="panel" aria-labelledby="rv-streaks">
          <h2 id="rv-streaks">Streaks</h2>
          {r.stretches.map((s) => (
            <div key={s.kind} className="rv-streak">
              <div className="panel-head"><strong>{s.kind === "morning" ? "Morning stretch" : "Night stretch"}</strong><span className="mono"><b className="gold">{plural(s.streak.current, "day")}</b> · best {s.streak.best}</span></div>
              <Marks days={s.days.map((mark, i) => ({ name: names[i]!, mark }))} />
            </div>
          ))}
          <ul className="rv-list">
            <li><span>Workouts</span><span className="mono"><b className="gold">{plural(r.workoutStreak.current, "week")}</b> · best {r.workoutStreak.best}</span></li>
            <li><span>To-dos ticked</span><span className="mono">{r.todos.done}</span></li>
            <li><span>Quests finished</span><span className="mono">{r.quests.total ? `${r.quests.done} of ${r.quests.total}` : "None accepted"}</span></li>
          </ul>
        </section>
        </div>
      </div>
    </>
  );
}

/** The week's numbers, workouts, streaks and what slipped, under Observatory's Weekly review. */
export function ReviewWeek({ data, monday, now }: { data: ReviewData; monday: string; now: number }) {
  const base = useMemo(() => {
    const sessions = data.sessions.map((s) => liveSession(s, now) ?? s);
    const prog = progression({
      sessions, papers: data.academy.papers, attempts: data.academy.attempts, blocks: data.blocks, quests: data.choices.quests,
      exams: data.academy.exams, athlete: data.athlete.events, todos: data.todos, worn: data.choices.worn, now,
    });
    return { sessions, prog };
  }, [data, now]);
  const review = useMemo(() => weekReview({
    day: monday, now, sessions: base.sessions, activities: data.activities.all, blocks: data.blocks,
    papers: data.academy.papers, attempts: data.academy.attempts, ticks: data.academy.ticks,
    workouts: data.athlete.workouts, athlete: data.athlete.events, planMode: savedMode(),
    todos: data.todos, quests: base.prog.quests, ledger: base.prog.ledger,
  }), [data, base, monday, now]);
  return <div className="review"><Week r={review} /></div>;
}
