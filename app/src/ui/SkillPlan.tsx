/** The skill plan under the weekly routine (D-072): this week's goal, practice and test for each track. */
import { useEffect, useState } from "react";
import type { BlockView } from "../../../shared/src/chronos";
import { lightWeekChoices, trackNow, type Track, type TrackNow } from "../../../shared/src/tracks";
import { loadTracks, moveLightWeek, setResult } from "../db/tracks";
import { db, sync } from "../state";
import "./SkillPlan.css";

const shortDate = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const label = (t: Track, now: TrackNow) =>
  now.state === "before" ? `Starts Mon ${shortDate(t.start)}`
  : now.state === "light" ? "Light week"
  : now.state === "done" ? "Plan finished"
  : `Step ${now.index + 1} of ${t.steps.length}`;

export function SkillPlan({ today, blocks, fail }: {
  today: string;
  /** Changes when a routine file loads or a sync lands, which is when the plan may have changed too. */
  blocks: readonly BlockView[];
  fail: (err: unknown) => void;
}) {
  const [tracks, setTracks] = useState<Track[]>([]);
  const refresh = async () => setTracks(await loadTracks(db));
  useEffect(() => { refresh().catch(fail); }, [blocks]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!tracks.length) return null;
  const run = (work: Promise<unknown>) => void work.then(refresh).then(() => sync.soon()).catch(fail);
  const withLight = tracks.find((t) => t.light);

  return (
    <section className="panel skill-plan" aria-labelledby="skill-title">
      <div className="panel-head">
        <h2 id="skill-title">Skill plan</h2>
        {withLight && (
          <label className="sp-light">Mock week
            <select value={withLight.lightWeek ?? ""} onChange={(e) => run(moveLightWeek(db, tracks, e.target.value || null))}>
              <option value="">None</option>
              {lightWeekChoices(withLight).map((d) => <option key={d} value={d}>Mon {shortDate(d)}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="sp-tracks">
        {tracks.map((t) => {
          const now = trackNow(t, today);
          const step = now.step;
          return (
            <article key={t.id} aria-labelledby={`track-${t.id}`}>
              <h3 id={`track-${t.id}`}>{t.name}</h3>
              <p className="mono small">{label(t, now)}</p>
              {step ? <>
                <b>{step.goal}</b>
                <p>{step.practice}</p>
                {step.resource && <p><a href={step.resource.url} target="_blank" rel="noreferrer">{step.resource.name}</a></p>}
                <p className="sp-test"><small>{now.state === "light" ? "Optional" : "Ready when"}</small>{step.test}</p>
              </> : <p>Every step is passed.</p>}
              {now.state === "step" && <button className="primary" aria-label={`Passed the ${t.name} test`} onClick={() => run(setResult(db, t.id, now.index, true))}>I passed the test</button>}
              {now.state === "passed" && (
                <p className="sp-passed" role="status">Passed. {now.index + 1 < t.steps.length ? "The next step opens on Monday, so play or rest until then." : "That was the last step."}{" "}
                  <button className="link" aria-label={`Undo the ${t.name} pass`} onClick={() => run(setResult(db, t.id, now.index, false))}>Undo</button></p>
              )}
              {t.note && <details><summary>How each session runs</summary><p>{t.note}</p></details>}
            </article>
          );
        })}
      </div>
      <p className="hint">Not passed yet? The step stays until you pass it, so nothing piles up.</p>
    </section>
  );
}
