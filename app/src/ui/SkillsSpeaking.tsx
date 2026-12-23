/** Public speaking: each talk with a score Dan gives himself, one thing to change next time, and feedback on the ones he records. */
import { useState } from "react";
import { levelOf, MAX_NOTE, MAX_TITLE, skillTrack, type Saved, type TalkBody } from "../../../shared/src/skills";
import { deleteSkill, saveSkill } from "../db/skills";
import { db } from "../state";
import { NotebookPanel } from "./SkillsNotebook";
import { deleteRecording, RecordTalkDialog, TalkPage, TalkRadar, TraitPanels } from "./SkillsTalk";
import { Aside, FirstTime, FormDialog, Hero, hrefs, monthDay, Panel, plural, ScoreLine, SkillBar, StartButton, type Sk } from "./SkillsParts";

type Talk = Saved<TalkBody>;
const length = (s: number) => (s < 60 ? `${s} sec` : `${Math.floor(s / 60)} min${s % 60 ? ` ${String(s % 60).padStart(2, "0")} sec` : ""}`);

export function SpeakingPage({ sk, q }: { sk: Sk; q: URLSearchParams }) {
  const talk = q.get("talk");
  const [editing, setEditing] = useState<Talk | null>(null);
  return talk ? <><TalkPage key={talk} sk={sk} id={talk} onEdit={setEditing} />{editing && <TalkDialog sk={sk} talk={editing} seconds={0} onClose={() => setEditing(null)} />}</> : <Talks sk={sk} q={q} />;
}

function Talks({ sk, q }: { sk: Sk; q: URLSearchParams }) {
  const timed = Number(q.get("log")) || 0;
  const [editing, setEditing] = useState<Talk | "new" | null>(timed ? "new" : null);
  const [recording, setRecording] = useState(false);
  const [all, setAll] = useState(false);
  const record = <button onClick={() => setRecording(true)}>Record a talk</button>;
  const last = sk.talks.at(-1), earlier = sk.talks.slice(0, -1).reverse(), line = sk.talks.slice(-6);
  const track = skillTrack(sk.tracks, "speaking");
  const improve = [...sk.talks].reverse().find((t) => t.improve);
  return <>
    <SkillBar skill="speaking" name="Public speaking" />
    {last ? <Hero skill="speaking" cap={`Last talk · ${monthDay(last.on)}`} title={last.title} acts={<><StartButton sk={sk} skill="speaking" what="rehearsal" />{record}<button onClick={() => setEditing("new")}>Log a talk</button><button onClick={() => setEditing(last)}>Edit last talk</button></>}>
      {length(last.seconds)} · Self-score {last.score}/10 · <a href={hrefs.talk(last.id)}>{sk.feedback.has(last.id) ? "See the feedback" : "Open this talk"}</a></Hero>
      : <Hero skill="speaking" cap={track ? `Level ${String(levelOf(track, sk.today).level).padStart(2, "0")}` : "First session"} title="Introduce yourself in 30 seconds." acts={<><StartButton sk={sk} skill="speaking" />{record}<button onClick={() => setEditing("new")}>Add a past talk</button></>}>
        Say your name, one interest and why it matters to you. Speak without a script.</Hero>}
    <TalkRadar sk={sk} />
    {!last ? <FirstTime sk={sk} skill="speaking" kit="Somewhere you can talk aloud" track={[["Record it and get feedback", "See what went well and what to improve, with your own words as the evidence."], ["Rate your talk", "Give your delivery a score from 1 to 10."], ["Choose one change", "Write down one thing to try on your next attempt."]]} />
      : <div className="sk-pair">
        <Panel title="Delivery score" side="Self-rated · out of 10">
          {line.length > 1 ? <ScoreLine label="Self-score of each talk" low={0} high={10} points={line.map((t) => ({ key: t.id, x: monthDay(t.on), y: t.score }))} /> : <h3>{last.score} out of 10 on {monthDay(last.on)}</h3>}
          <p className="muted">{line.length > 1 ? `Last ${line.length} talks.` : "A line appears after your second talk."} 1 means hard to follow, 10 means clear and confident.</p>
        </Panel>
        <Panel title="One thing to improve" side="Next rehearsal">
          <h3>{improve?.improve ?? "Choose one thing to change."}</h3>
          {improve?.line && <Aside title="Try this line"><p>“{improve.line}”</p></Aside>}
          <div className="acts"><button onClick={() => setEditing(improve ?? last)}>{improve ? "Edit improvement" : "Add an improvement"}</button></div>
        </Panel></div>}
    <TraitPanels sk={sk} />
    {earlier.length > 0 && <Panel title="Earlier talks" side={plural(earlier.length, "talk")}><ul className="sk-list">{earlier.slice(0, all ? undefined : 4).map((t) => <li key={t.id}><div><strong><a href={hrefs.talk(t.id)}>{t.title}</a></strong><small>{[monthDay(t.on), length(t.seconds), t.improve].filter(Boolean).join(" · ")}</small></div><b className="sk-score">{t.score}/10</b><button aria-label={`Edit ${t.title}`} onClick={() => setEditing(t)}>Edit</button></li>)}</ul>
      {earlier.length > 4 && <div className="acts"><button onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${earlier.length}`}</button></div>}</Panel>}
    <NotebookPanel sk={sk} skill="speaking" />
    {recording && <RecordTalkDialog sk={sk} onClose={() => setRecording(false)} />}
    {editing && <TalkDialog sk={sk} talk={editing === "new" ? null : editing} seconds={timed} onClose={() => { setEditing(null); if (timed) location.replace(hrefs.skill("speaking")); }} />}
  </>;
}

function TalkDialog({ sk, talk, seconds: timed, onClose }: { sk: Sk; talk: Talk | null; seconds: number; onClose: () => void }) {
  const start = talk?.seconds ?? timed;
  const [title, setTitle] = useState(talk?.title ?? "");
  const [on, setOn] = useState(talk?.on ?? sk.today);
  const [min, setMin] = useState(start ? String(Math.floor(start / 60)) : "");
  const [sec, setSec] = useState(start ? String(start % 60) : "");
  const [score, setScore] = useState<number | null>(talk?.score ?? null);
  const [improve, setImprove] = useState(talk?.improve ?? "");
  const [line, setLine] = useState(talk?.line ?? "");
  const m = Number(min || 0), s = Number(sec || 0);
  const seconds = Number.isInteger(m) && Number.isInteger(s) && m >= 0 && m <= 239 && s >= 0 && s < 60 ? m * 60 + s : 0;
  return <FormDialog title={talk ? "Edit talk" : "Log a talk"} ready={!!title.trim() && seconds > 0 && score !== null && !!on && on <= sk.today} onClose={onClose}
    save={() => sk.run(() => saveSkill(db, "talk.set", { title: title.trim(), on, seconds, score: score!, improve: improve.trim(), line: line.trim() }, talk?.id))}
    remove={talk ? { text: "Delete talk", ask: `Delete ${talk.title}? Its feedback goes too, and any recording on this device.`, go: async () => { const ok = await sk.run(() => deleteSkill(db, talk.id)); if (ok) { await deleteRecording(talk.id); location.hash = hrefs.skill("speaking"); } return ok; } } : undefined}>
    <label>What was it about?<input autoFocus={!talk} maxLength={MAX_TITLE} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
    <div className="sk-fields"><label>Minutes<input inputMode="numeric" value={min} onChange={(e) => setMin(e.target.value)} /></label><label>Seconds<input inputMode="numeric" value={sec} onChange={(e) => setSec(e.target.value)} /></label>
      <label>Date<input type="date" max={sk.today} value={on} onChange={(e) => setOn(e.target.value)} /></label></div>
    <fieldset className="sk-scores"><legend>How clear and confident was it? 1 is hard to follow, 10 is clear and confident.</legend>{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <button type="button" key={n} aria-pressed={score === n} aria-label={`${n} out of 10`} onClick={() => setScore(n)}>{n}</button>)}</fieldset>
    <label>One thing to improve (optional)<input maxLength={MAX_NOTE} value={improve} onChange={(e) => setImprove(e.target.value)} /></label>
    <label>A line to try next time (optional)<input maxLength={MAX_NOTE} value={line} onChange={(e) => setLine(e.target.value)} /></label>
  </FormDialog>;
}
