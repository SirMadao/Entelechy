import { athleteToday } from "../../../shared/src/athlete";
import type { AthleteData } from "../db/athlete";
import "./AthleteToday.css";

function Flame({done, active}:{done:boolean;active:boolean}){
  return <svg className="habit" viewBox="0 0 48 48" aria-hidden="true">
    <circle cx="24" cy="24" r="21" fill="none" stroke={done?"var(--accent)":"var(--line)"} strokeWidth="3"/>
    <path className={active?"lit":""} fill={active?"var(--xp)":"var(--line-control)"} d="M23 10C25 22 12 21 15 31A10 10 0 0 0 34 26L31 21 29 25Q30 16 23 10Z"/>
  </svg>;
}
export function AthleteToday({log,today}:{log:AthleteData;today:string}){
  const summary=athleteToday(log.routines,log,today);
  return <section className="panel athlete-today" aria-label="Athlete today">
    <h2>Athlete today</h2>
    <div>
      {(["morning","night"] as const).map(k=>{
        const {done,minutes,streak}=summary[k];
        const name=k==="morning"?"Morning":"Night";
        return <article key={k}><Flame done={done} active={!!streak.current}/>
          <strong>{name} stretches · {done?"Done":minutes+" min"}</strong>
          <p className="muted">{done?minutes+" min · ":""}{streak.current} day streak</p>
          <a className="button" href={"#/athlete?start="+k}>{done?"Repeat":"Start"} {k}</a>
        </article>;
      })}
      <article><Flame done={!!summary.workouts.length} active={!!summary.workoutStreak.current}/>
        <strong>Workouts · {summary.workouts.length} today</strong>
        <p className="muted">{summary.workoutStreak.current} week streak</p>
        <a className="button" href="#/athlete?start=workout">Log workout</a>
      </article>
    </div>
  </section>;
}
