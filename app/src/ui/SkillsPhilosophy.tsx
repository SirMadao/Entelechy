/** Philosophy: a skill whose work is reading, thinking and writing, so its notebook comes first (D-087). */
import { levelOf, skillTrack } from "../../../shared/src/skills";
import { duration } from "./format";
import { NotebookPanel } from "./SkillsNotebook";
import { Aside, dayOf, Hero, Panel, plural, SkillBar, StartButton, taskOf, hrefs, type Sk } from "./SkillsParts";

export function PhilosophyPage({ sk }: { sk: Sk; q: URLSearchParams }) {
  const { task, rest, step } = taskOf(sk.tracks, "philosophy", sk.today);
  const track = skillTrack(sk.tracks, "philosophy");
  const rows = sk.rows.filter((r) => r.skill === "philosophy");
  return <>
    <SkillBar skill="philosophy" name="Philosophy" />
    <Hero skill="philosophy" cap={track ? `Level ${String(levelOf(track, sk.today).level).padStart(2, "0")} · ${step.goal}` : `First session · ${step.goal}`} title={task}
      acts={<><StartButton sk={sk} skill="philosophy" what="session" /><a className="button" href={hrefs.newPage("philosophy")}>Write a page</a></>}>{rest}</Hero>
    <NotebookPanel sk={sk} skill="philosophy" />
    <div className="sk-pair">
      <Panel title="Can you do this?" side="This step's test"><h3>{step.test}</h3>{step.resource && <Aside title="Read or watch"><p><a href={step.resource.url} target="_blank" rel="noreferrer">{step.resource.name} ↗</a></p></Aside>}</Panel>
      <Panel title="Last sessions" side={rows.length ? plural(rows.length, "session") : undefined}>
        {rows.length ? <ul className="sk-list">{rows.slice(0, 4).map((r) => <li key={r.id}><div><strong>{r.note || "No note"}</strong><small>{dayOf(r.at)} · {duration(r.ms)}</small></div></li>)}</ul>
          : <p className="empty-state">Each session ends with one sentence for next time. They show up here.</p>}
      </Panel>
    </div>
  </>;
}
