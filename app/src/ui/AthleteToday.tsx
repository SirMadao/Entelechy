import { athleteToday } from "../../../shared/src/athlete";
import type { AthleteData } from "../db/athlete";
import "./AthleteToday.css";

export function AthleteToday({log,today}:{log:AthleteData;today:string}){
  const summary=athleteToday(log.routines,log,today);
  return <section className="panel athlete-today" aria-label="Athlete today">
    <h2>Athlete today</h2>
    <div>
      {(["morning","night"] as const).map(k=>{
        const {done,minutes,streak}=summary[k];
        const name=k==="morning"?"Morning":"Night";
        return <article key={k}>
          <strong>{name} stretches · {done?"Done":minutes+" min"}</strong>
          <p className="muted">{done?minutes+" min · ":""}{streak.current} day streak</p>
          <a className="button" href={"#/athlete?start="+k}>{done?"Repeat":"Start"} {k}</a>
        </article>;
      })}
      <article>
        <strong>Workouts · {summary.workouts.length} today</strong>
        <p className="muted">{summary.workoutStreak.current} week streak</p>
        <a className="button" href="#/athlete?start=workout">Log workout</a>
      </article>
    </div>
  </section>;
}
