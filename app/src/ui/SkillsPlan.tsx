/** A skill's plan: the path of milestones, the step to practise, and each week's practice and test. */
import { useState, type CSSProperties } from "react";
import { addDays, mondayOf } from "../../../shared/src/chronos";
import { starterPlan } from "../../../shared/src/skill-plans";
import { practiceWeeks, SKILL_INFO, splitTask, type Skill } from "../../../shared/src/skills";
import type { Track } from "../../../shared/src/tracks";
import { setUpPlan } from "../db/skills";
import { setResult } from "../db/tracks";
import { db } from "../state";
import { duration } from "./format";
import { useNamePage } from "./pageTitle";
import { Aside, FormDialog, hrefs, monthDay, Panel, plural, PracticeBars, StartButton, taskOf, type Sk } from "./SkillsParts";

/** `step` counts from 1: the step to show first, when a link asks for one. */
export function PlanPage({ sk, skill, step = null }: { sk: Sk; skill: Skill; step?: number | null }) {
  const name = SKILL_INFO[skill].name;
  useNamePage(`${skill === "speaking" ? "Speaking" : name} plan`);
  const current = taskOf(sk.tracks, skill, sk.today);
  return <>
    <div className="sk-bar"><a className="button" href={hrefs.home}>Back to skills</a><a className="button" href={hrefs.skill(skill)}>{skill === "speaking" ? "Open talks" : `Open ${name.toLowerCase()}`}</a></div>
    {current.track ? <Plan sk={sk} skill={skill} track={current.track} first={step && current.track.steps[step - 1] ? step - 1 : null} /> : <SetUp sk={sk} skill={skill} />}
  </>;
}

function SetUp({ sk, skill }: { sk: Sk; skill: Skill }) {
  const monday = mondayOf(sk.today);
  const [start, setStart] = useState(monday);
  const { steps } = starterPlan(skill, monday);
  return <Panel title="Set up your plan" side="12 weeks">
    <h3>Twelve steps, one test each.</h3>
    <p className="muted">Pass a step’s test and the next one opens on Monday. A step you don’t pass simply stays.</p>
    <ol className="sk-preview">{steps.map((s) => <li key={s.goal}>{s.goal}</li>)}</ol>
    <div className="acts sk-setup"><label>Start on<select value={start} onChange={(e) => setStart(e.target.value)}>{Array.from({ length: 6 }, (_, i) => addDays(monday, 7 * i)).map((d, i) => <option key={d} value={d}>{i ? `Mon ${monthDay(d)}` : "This week"}</option>)}</select></label>
      <button className="primary" onClick={() => void sk.run(() => setUpPlan(db, skill, start))}>Use this plan</button></div>
    <p className="muted">Have a plan in a routine file? Load the file in <a href="#/chronos">Chronos</a> and it shows here instead.</p>
  </Panel>;
}

function Plan({ sk, skill, track, first }: { sk: Sk; skill: Skill; track: Track; first: number | null }) {
  const { now, index, step, task, rest } = taskOf(sk.tracks, skill, sk.today);
  const [picked, setPicked] = useState<number | null>(first);
  const [testing, setTesting] = useState(false);
  const passed = track.passedAt.filter((p) => p !== null).length;
  const weeksLong = track.steps.length + (track.light ? 1 : 0);
  const mine = sk.rows.filter((r) => r.skill === skill);
  const tests = sk.tests.get(track.id) ?? [];
  const weeks = practiceWeeks(track, mine, tests, sk.today);
  const shown = weeks.reduce((n, w) => n + w.ms, 0);
  const passes = weeks.filter((w) => w.result === "pass").length, retries = weeks.filter((w) => w.result === "retry").length;
  const other = picked !== null && picked !== index ? track.steps[picked]! : null;
  const [otherTask, otherRest] = splitTask(other?.practice ?? "");
  const state = now!.state;
  return <>
    <Panel title={`${SKILL_INFO[skill].name} · ${weeksLong}-week plan`} side={`${passed} of ${track.steps.length} passed`}>
      <ol className="sk-path">{track.steps.map((s, i) => {
        const status = track.passedAt[i] !== null ? "passed" : i === index && state !== "passed" ? "current" : "ahead";
        return <li key={i} data-status={status} style={place(i, track.steps.length)}>
          <button aria-pressed={picked === i || (picked === null && i === index)} aria-label={`Step ${i + 1}, ${s.goal}, ${status}`} onClick={() => setPicked(i === index ? null : i)}><b>{String(i + 1).padStart(2, "0")}</b><span>{s.goal}</span></button>
        </li>;
      })}</ol>
      <div className="sk-key"><span data-key="passed">Passed</span><span data-key="current">Current</span><span data-key="ahead">Ahead</span><small>The next step opens on the Monday after a pass. Tap a step to see it.</small></div>
    </Panel>
    <div className="sk-pair">
      {other ? <Panel title={`Step ${picked! + 1} · ${other.goal}`} side={track.passedAt[picked!] !== null ? "Passed" : "Ahead"}>
        <h3>{otherTask}</h3>{otherRest && <p className="muted">{otherRest}</p>}
        <Aside title="Test"><p>{other.test}</p></Aside>
        <div className="acts"><button onClick={() => setPicked(null)}>Back to the current step</button></div>
      </Panel> : <Panel title={state === "light" ? `Light week · ${step.goal}` : state === "done" ? "Plan complete" : `Step ${index! + 1} · ${step.goal}`} side={`${sk.minutesFor(skill)} min`}>
        <h3>{state === "done" ? "You passed every step." : task}</h3>
        {state !== "done" && rest && <p className="muted">{rest}</p>}
        {step.resource && <p><a href={step.resource.url} target="_blank" rel="noreferrer">{step.resource.name} ↗</a></p>}
        {state === "passed" ? <div className="sk-passed" role="status"><strong>Test passed</strong><p>{passed === track.steps.length ? "That was the last step." : `The next step opens on ${monthDay(addDays(mondayOf(sk.today), 7))}. Play or rest until then.`}</p>
          <button className="link" onClick={() => void sk.run(() => setResult(db, track.id, index!, false))}>Undo this pass</button></div>
          : state !== "done" && <Aside title={state === "light" ? "Optional this week" : "Ready to move on?"}><p>{step.test}</p></Aside>}
        <div className="acts"><StartButton sk={sk} skill={skill} />{state === "step" && <button onClick={() => setTesting(true)}>Log test result</button>}<a href={hrefs.practice(skill)}>Change length</a></div>
        {state === "before" && <p className="muted">The plan starts on {monthDay(track.start)}. You can practise now, and log the test from then.</p>}
        {track.note && <details><summary>How each session runs</summary><p>{track.note}</p></details>}
      </Panel>}
      {!mine.length && !tests.length ? <Panel title="Practice and tests" side="No sessions yet"><h3>Start with one short session.</h3><p className="muted">Your weekly minutes and test results will appear here after you log them.</p>
        <Aside title="How it works"><p>A retry keeps you on this step. Pass the test and the next one opens on Monday.</p></Aside></Panel>
        : <Panel title="Practice and tests" side={plural(weeks.length, "week")}><PracticeBars weeks={weeks} />
          <div className="sk-sum"><span>Shown · {duration(shown)}</span><span>{plural(passes, "pass", "passes")} · {plural(retries, "retry", "retries")}</span></div></Panel>}
    </div>
    {testing && <TestDialog sk={sk} track={track} step={index!} onClose={() => setTesting(false)} />}
  </>;
}

/** Where a milestone sits on the winding path: left to right, then back again. Six across on a PC, three on a phone. */
function place(i: number, total: number) {
  const on = (cols: number) => {
    const row = Math.floor(i / cols), back = row % 2 === 1, along = i % cols;
    const turn = along === cols - 1;
    return { col: back ? cols - along : along + 1, row: row + 1, link: i === total - 1 ? "none" : turn ? (back ? "down-left" : "down-right") : back ? "left" : "right" };
  };
  const pc = on(6), phone = on(3);
  const shape = (l: string) => ({
    none: ["0", "0", "0", "0", "0"], right: ["50%", "100%", "0", "0", "0"], left: ["-50%", "100%", "0", "0", "0"],
    "down-right": ["50%", "46%", "1", "1", "0"], "down-left": ["4%", "46%", "1", "0", "1"],
  })[l]!;
  const vars = (p: string, x: ReturnType<typeof on>) => { const [left, width, down, r, l] = shape(x.link); return { [`--${p}c`]: x.col, [`--${p}row`]: x.row, [`--${p}x`]: left, [`--${p}w`]: width, [`--${p}d`]: down, [`--${p}right`]: r, [`--${p}left`]: l }; };
  return { ...vars("a", pc), ...vars("b", phone) } as CSSProperties;
}

export function TestDialog({ sk, track, step, onClose, onSaved }: { sk: Sk; track: Track; step: number; onClose: () => void; onSaved?: () => void }) {
  const [passed, setPassed] = useState<boolean | null>(null);
  return <FormDialog title="Log test result" ready={passed !== null} onClose={onClose}
    save={async () => { const ok = await sk.run(() => setResult(db, track.id, step, passed!)); if (ok) onSaved?.(); return ok; }}>
    <Aside title="Pass when"><p>{track.steps[step]!.test}</p></Aside>
    <div className="sk-choice" role="group" aria-label="How did it go?">
      <button type="button" aria-pressed={passed === true} onClick={() => setPassed(true)}><strong>I passed</strong><small>The next step opens on Monday.</small></button>
      <button type="button" aria-pressed={passed === false} onClick={() => setPassed(false)}><strong>Not yet</strong><small>Logged as a retry. The step stays open.</small></button>
    </div>
  </FormDialog>;
}
