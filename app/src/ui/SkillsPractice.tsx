/** Practice: the shared focus timer (Sanctuary's) on one task, then a note for next time. */
import { useState } from "react";
import { barsText, MAX_NOTE, SKILL_INFO, skillNamed, type Skill } from "../../../shared/src/skills";
import { focusMs, parsePlannedLength } from "../../../shared/src/timer";
import { finishSession, pauseSession, resumeSession, type SessionView } from "../db/timer";
import { write } from "../db/write";
import { db, useNow } from "../state";
import { duration } from "./format";
import { useNamePage } from "./pageTitle";
import { Aside, dayOf, hrefs, Panel, taskOf, type Sk } from "./SkillsParts";
import { TestDialog } from "./SkillsPlan";

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };
const TICKS = Array.from({ length: 60 }, (_, i) => i);

function Dial({ share, time, label, running }: { share: number; time: string; label: string; running?: boolean }) {
  return <div className="sk-dial">
    <svg viewBox="0 0 280 280" aria-hidden="true">
      <circle cx="140" cy="140" r="138" />
      {TICKS.map((i) => <path key={i} d={i % 5 ? "M140 4v4" : "M140 2v11"} data-long={i % 5 === 0 || undefined} transform={`rotate(${i * 6} 140 140)`} />)}
      <circle className="track" cx="140" cy="140" r="121" /><circle className="arc" cx="140" cy="140" r="121" pathLength="100" strokeDasharray={`${100 * Math.max(0, Math.min(1, share))} 100`} transform="rotate(-90 140 140)" />
      <circle cx="140" cy="140" r="108" />
    </svg>
    <div><strong role={running === undefined ? undefined : "timer"} aria-live="off">{time}</strong><span className="mono">{label}</span></div>
  </div>;
}

export function PracticePage({ sk, skill, done }: { sk: Sk; skill: Skill; done: string | null }) {
  const name = SKILL_INFO[skill].name;
  const session = sk.open;
  const doing = session && (sk.about.get(session.id)?.skill ?? skillNamed(sk.activities.all.find((a) => a.id === session.activityId)?.name ?? ""));
  const finished = !session && done ? sk.rows.find((r) => r.id === done && r.skill === skill) : undefined;
  useNamePage(finished ? "Finish practice" : doing === skill ? "In session" : "Practice");
  const { track, now, index, step, task, rest } = taskOf(sk.tracks, skill, sk.today);
  const last = sk.rows.find((r) => r.skill === skill && r.note) ?? sk.rows.find((r) => r.skill === skill);
  const cap = `${name}${now?.state === "light" ? " · Light week" : track && index !== null ? ` · Step ${index + 1}` : ""}`;
  const piece = skill === "piano" ? sk.pieces[0] : undefined;
  const about = [piece && [piece.title, piece.focus && barsText(piece.focus).toLowerCase()].filter(Boolean).join(", "), rest].filter(Boolean).join(" · ");
  return <>
    <div className="sk-bar"><a className="button" href={hrefs.skill(skill)}>Back to {skill === "speaking" ? "talks" : name.toLowerCase()}</a><span className="mono">Practice</span></div>
    {session && doing !== skill ? <Panel title="Timer in use"><h3>{doing ? `You are practising ${SKILL_INFO[doing].name.toLowerCase()}.` : "Another session is running."}</h3>
      <p className="muted">Finish it first, then start this one.</p><div className="acts"><a className="button" href={doing ? hrefs.practice(doing) : "#/sanctuary"}>Open the running timer</a></div></Panel>
      : finished ? <Finished key={finished.id} sk={sk} skill={skill} id={finished.id} cap={cap} />
      : <section className="panel sk-stage" aria-label="Practice timer">
        {session ? <Running sk={sk} skill={skill} session={session} cap={cap} task={task} about={about} /> : <Ready sk={sk} skill={skill} cap={cap} task={task} about={about} />}
      </section>}
    {!finished && <div className="sk-pair">
      <Panel title="What to aim for" side={step.goal}><h3>{step.test}</h3>{step.resource && <Aside title="Guide"><p><a href={step.resource.url} target="_blank" rel="noreferrer">{step.resource.name} ↗</a></p></Aside>}</Panel>
      {last ? <Panel title="Last practice" side={dayOf(last.at)}><h3>{last.note ? `“${last.note}”` : "No note from last time."}</h3><Aside title="Previous session"><p>{duration(last.ms)}{last.step !== null && track?.steps[last.step] ? ` · ${track.steps[last.step]!.goal}` : ""}</p></Aside></Panel>
        : <Panel title="First session" side="No notes yet"><h3>Finish with one sentence.</h3><Aside title="After practice"><p>Jot down the part you want to try again.</p></Aside></Panel>}
    </div>}
  </>;
}

interface Task { sk: Sk; skill: Skill; cap: string; task: string; about: string }

function Ready({ sk, skill, cap, task, about }: Task) {
  const [text, setText] = useState<string | null>(null);
  const minutes = text === null ? sk.minutesFor(skill) : parsePlannedLength(text);
  return <>
    <Dial share={0} time={minutes ? clock(minutes * 60_000) : "--:--"} label="Planned" />
    <div><p className="sk-cap">{cap}</p><h3>{task}</h3>{about && <p className="sk-lead">{about}</p>}
      {text !== null && <label className="sk-length">Minutes to practise<input autoFocus inputMode="numeric" value={text} aria-invalid={!minutes} onChange={(e) => { setText(e.target.value); const n = parsePlannedLength(e.target.value); if (n) sk.setMinutes(skill, n); }} />{!minutes && <small className="error">Enter 1 to 600 minutes.</small>}</label>}
      <div className="acts"><button className="primary" disabled={!minutes} onClick={() => sk.start(skill, minutes!)}>Start {minutes ?? ""} min practice</button>
        {text === null && <button onClick={() => setText(String(sk.minutesFor(skill)))}>Change length</button>}</div></div>
  </>;
}

function Running({ sk, skill, session, cap, task, about }: Task & { session: SessionView }) {
  const now = Math.max(useNow(1000), Date.now());
  const running = session.state === "running";
  const ms = focusMs(session.events, now), planned = (session.plannedMin ?? 0) * 60_000, over = ms > planned;
  const act = (work: typeof pauseSession) => { const at = Date.now(); return sk.run(() => work(db, session.id, at)); };
  return <>
    <Dial running={running} share={planned ? ms / planned : 0} time={over ? `${planned ? "+" : ""}${clock(Math.floor((ms - planned) / 1000) * 1000)}` : clock(planned - ms)} label={!running ? "Paused" : !planned ? "So far" : over ? "Over your plan" : "Remaining"} />
    <div><p className="sk-cap">{cap}</p><h3>{task}</h3>{about && <p className="sk-lead">{about}</p>}
      <div className="acts"><button className="primary" onClick={() => void act(running ? pauseSession : resumeSession)}>{running ? "Pause practice" : "Resume practice"}</button>
        <button onClick={() => void act(finishSession).then((ok) => { if (ok) location.hash = hrefs.finished(skill, session.id); })}>{over ? "Finish" : "Finish early"}</button></div></div>
  </>;
}

/** Shown after the session is safely saved, so leaving here loses nothing. */
function Finished({ sk, skill, id, cap }: { sk: Sk; skill: Skill; id: string; cap: string }) {
  const row = sk.rows.find((r) => r.id === id)!;
  const { track, now, index, step } = taskOf(sk.tracks, skill, sk.today);
  const [note, setNote] = useState(row.note);
  const [saved, setSaved] = useState(!!row.note);
  const [testing, setTesting] = useState(false);
  const held = !row.ms;
  const save = () => sk.run(() => write(db, "skill.session", id, { skill, track: track?.id ?? null, step: row.step, ...sk.about.get(id), note: note.trim() })).then((ok) => setSaved(ok));
  return <>
    <section className="panel sk-stage" aria-label="Session complete">
      <Dial share={1} time={clock(Math.floor(row.ms / 1000) * 1000)} label="Completed" />
      <div><p className="sk-cap">{cap}</p><h3>Session complete</h3>
        {held && <p className="sk-lead">This session is over three hours, so it counts once you check it in <a href="#/sanctuary">Sanctuary</a>.</p>}
        <label className="sk-note">One sentence for next time (optional)<textarea rows={3} maxLength={MAX_NOTE} value={note} onChange={(e) => { setNote(e.target.value.replace(/\n/g, " ")); setSaved(false); }} /></label>
        <div className="acts"><button className="primary" disabled={saved || !note.trim()} onClick={() => void save()}>{saved && note.trim() ? "Note saved" : "Save practice note"}</button>
          <a className="button" href={hrefs.skill(skill)}>{saved ? "Done" : "Skip note"}</a>
          {skill === "speaking" && <a className="button" href={hrefs.logTalk(Math.max(1, Math.round(row.ms / 1000)))}>Log this talk</a>}</div></div>
    </section>
    {track && now?.state === "step" && <Panel title="Your next step" side={`Step ${index! + 1}`}><h3>Ready for the test?</h3><Aside title="Pass when"><p>{step.test}</p></Aside>
      <div className="acts"><button className="primary" onClick={() => setTesting(true)}>Log test result</button><a className="button" href={hrefs.skill(skill)}>Test later</a></div></Panel>}
    {track && now?.state === "passed" && <Panel title="Your next step"><div className="sk-passed" role="status"><strong>Test passed</strong><p>{track.passedAt.includes(null) ? "The next step opens on Monday." : "That was the last step of the plan."} <a href={hrefs.plan(skill)}>See the plan</a></p></div></Panel>}
    {testing && track && <TestDialog sk={sk} track={track} step={index!} onClose={() => setTesting(false)} />}
  </>;
}
