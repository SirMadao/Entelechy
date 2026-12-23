/** Recording a talk, the feedback on it, and what Dan is good and less good at over several (D-092). */
import { Fragment, useEffect, useRef, useState } from "react";
import { newId } from "../../../shared/src/ids";
import { starterPlan } from "../../../shared/src/skill-plans";
import { MAX_TITLE, skillTrack, type Saved, type TalkBody } from "../../../shared/src/skills";
import { AREA_INFO, fillersPerMinute, isFiller, KEEP_FOR_VOICE, MAX_AUDIO_BYTES, MAX_TALK_FEEDBACK_S, measuredMarks, measuredPoints, mostCredits, pace, speakingRadar, TALKS_NEEDED, traits, type Area, type Mark, type Point, type TalkFeedbackBody, type Trait } from "../../../shared/src/speaking";
import type { VoiceStatus } from "../../../shared/src/nexus/voice";
import { media, saveRecording } from "../db/media";
import { saveSkill } from "../db/skills";
import { db } from "../state";
import { getFeedback, useTalkProgress } from "../talkFeedback";
import { useNamePage } from "./pageTitle";
import { Aside, FormDialog, Hero, hrefs, monthDay, Panel, plural, useBlobUrl, useMedia, type Sk } from "./SkillsParts";
import { RadarScope } from "./RadarScope";
import { useRecorder } from "./useRecorder";
import "./SkillsTalk.css";

type Talk = Saved<TalkBody>;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s) % 60).padStart(2, "0")}`;

/** The goal Dan had going into a talk: the improvement from the one before it. */
const goalFor = (talks: readonly Talk[], id: string) => {
  const i = talks.findIndex((t) => t.id === id);
  return [...talks.slice(0, i === -1 ? undefined : i)].reverse().find((t) => t.improve)?.improve ?? "";
};

/* ---------- recording ---------- */

/** How long a chosen file plays for, or null if the browser can't tell. */
function lengthOf(file: Blob): Promise<number | null> {
  return new Promise((done, fail) => {
    const url = URL.createObjectURL(file), audio = new Audio();
    const end = (work: () => void) => { URL.revokeObjectURL(url); work(); };
    audio.onloadedmetadata = () => end(() => done(Number.isFinite(audio.duration) ? audio.duration : null));
    audio.onerror = () => end(() => fail(new Error("unreadable")));
    audio.preload = "metadata";
    audio.src = url;
  });
}

export function RecordTalkDialog({ sk, onClose }: { sk: Sk; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [score, setScore] = useState<number | null>(null);
  const [send, setSend] = useState(true);
  const { state, take, setTake, problem, setProblem, seconds, record, stop } = useRecorder(MAX_TALK_FEEDBACK_S * 1000, true, { audioBitsPerSecond: 64_000 });
  const url = useBlobUrl(take?.blob);
  const goal = goalFor(sk.talks, "");

  async function choose(file: File | undefined) {
    if (!file) return;
    setProblem("");
    if (file.size > MAX_AUDIO_BYTES) return setProblem("That file is over 25 MB. Choose a shorter recording.");
    try {
      const length = await lengthOf(file);
      if (length === null) return setProblem("This browser can’t tell how long that file is. Try an M4A or MP3.");
      if (length > MAX_TALK_FEEDBACK_S) return setProblem("That recording is over 10 minutes. Choose a shorter one.");
      setTake({ blob: file, seconds: length });
      if (!title) setTitle(file.name.replace(/\.[^.]+$/, "").slice(0, MAX_TITLE).trim());
    } catch { setProblem("That file could not be opened as a recording. Try an M4A or MP3."); }
  }
  const save = async () => {
    const id = newId(), at = Date.now();
    const body: TalkBody = { title: title.trim(), on: sk.today, seconds: Math.max(1, Math.round(take!.seconds)), score: score!, improve: "", line: "" };
    const ok = await sk.run(async () => { await saveRecording(id, take!.blob); await saveSkill(db, "talk.set", body, id); });
    if (!ok) return false;
    if (send) void getFeedback({ ...body, id, at, savedAt: at }, goal);
    location.hash = hrefs.talk(id);
    return true;
  };
  return <FormDialog title="Record a talk" saveText={send ? "Save and get feedback" : "Save talk"} ready={!!take && state === "ready" && !!title.trim() && score !== null} onClose={onClose} save={save}>
    {goal && <p className="muted">Last time you wanted to improve this: {goal}</p>}
    <div className="sk-record">{state === "recording" ? <button type="button" className="primary" onClick={stop}>Stop recording</button>
      : <button type="button" className={take ? "" : "primary"} disabled={state === "asking"} onClick={record}>{take ? "Record again" : "Start recording"}</button>}
      <span className="mono" role="status">{state === "recording" ? `Recording ${clock(seconds)}` : state === "asking" ? "Waiting for the microphone" : take ? `Ready, ${clock(take.seconds)} long` : "Up to 10 minutes"}</span></div>
    {state === "ready" && !take && <label>Or choose a recording you already have<input type="file" accept="audio/*,.m4a,.mp3,.wav" onChange={(e) => void choose(e.target.files?.[0])} /></label>}
    {take && url && <audio controls src={url} />}
    {problem && <p className="error" role="alert">{problem}</p>}
    <label>What was it about?<input maxLength={MAX_TITLE} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
    <fieldset className="sk-scores"><legend>Your own score first. 1 is hard to follow, 10 is clear and confident.</legend>{Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <button type="button" key={n} aria-pressed={score === n} aria-label={`${n} out of 10`} onClick={() => setScore(n)}>{n}</button>)}</fieldset>
    <label className="tk-send"><input type="checkbox" checked={send} onChange={(e) => setSend(e.target.checked)} />Get feedback on this one</label>
    {send && <SendNotice seconds={take?.seconds ?? null} />}
  </FormDialog>;
}

/** What is sent and the most it can cost, shown before anything goes. */
function SendNotice({ seconds }: { seconds: number | null }) {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void fetch("/api/nexus/voice", { credentials: "same-origin" }).then((r) => (r.ok ? r.json() as Promise<VoiceStatus> : null))
      .then((s) => { if (live && s?.credits) setLeft(Math.max(0, s.credits.limit - s.credits.used)); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  const n = (v: number) => v.toLocaleString("en-GB"), most = mostCredits(seconds ?? 60), short = left !== null && left - most < KEEP_FOR_VOICE;
  return <>
    <p className="tk-notice tk-cost"><strong>{seconds === null ? `Up to ${n(most)} voice credits a minute` : `This one uses up to ${n(most)} voice credits`}{left !== null && `, and you have ${n(left)} left`}.</strong> {short ? `The last ${n(KEEP_FOR_VOICE)} each month are kept for Nexus’s voice, so feedback won’t run.` : `It won’t run if that would leave fewer than ${n(KEEP_FOR_VOICE)}, which are kept for Nexus’s voice.`}</p>
    <p className="muted tk-notice">For feedback, the recording is sent to ElevenLabs to turn it into text. The text, its title and what you last wanted to improve then go to Claude, which costs about 1p to 3p of Nexus’s £2 a month. Entelechy keeps the recording only on this device, though ElevenLabs may keep a copy in your account. Nexus can’t read any of it.</p>
  </>;
}

/* ---------- one talk ---------- */

/** Marks the ums in a line. */
const Said = ({ text }: { text: string }) => <>{text.split(" ").map((w, i) => <Fragment key={i}>{i > 0 && " "}{isFiller(w) ? <mark>{w}</mark> : w}</Fragment>)}</>;

function StepLink({ sk, area }: { sk: Sk; area: Area }) {
  const track = skillTrack(sk.tracks, "speaking"), goal = AREA_INFO[area].step;
  const i = (track ?? starterPlan("speaking", sk.today)).steps.findIndex((s) => s.goal === goal);
  return i === -1 ? null : <a className="tk-step" href={track ? hrefs.step("speaking", i) : hrefs.plan("speaking")}>Practise it: step {i + 1}, {goal}</a>;
}

function Points({ sk, points, steps, onPlay }: { sk: Sk; points: Point[]; steps?: boolean; onPlay: ((at: number) => void) | null }) {
  return <ol className="tk-points">{points.map((p, i) => <li key={i}>
    <p className="sk-cap">{AREA_INFO[p.area].name}</p>
    <p>{p.text}</p>
    {p.quote && <blockquote>“<Said text={p.quote} />”</blockquote>}
    {p.say && <p className="tk-say"><span className="muted">Try saying:</span> “{p.say}”</p>}
    {(p.at !== null && onPlay || steps) && <div className="acts">{p.at !== null && onPlay && <button onClick={() => onPlay(p.at!)}>Play from {clock(p.at)}</button>}{steps && <StepLink sk={sk} area={p.area} />}</div>}
  </li>)}</ol>;
}

export function TalkPage({ sk, id, onEdit }: { sk: Sk; id: string; onEdit: (talk: Talk) => void }) {
  const talk = sk.talks.find((t) => t.id === id);
  const feedback = sk.feedback.get(id);
  const recording = useMedia().find((m) => m.kind === "talk" && m.owner === id);
  const url = useBlobUrl(recording?.blob);
  const audio = useRef<HTMLAudioElement>(null);
  const progress = useTalkProgress(id);
  useNamePage("Talk feedback");
  const bar = <div className="sk-bar"><a className="button" href={hrefs.skill("speaking")}>Back to talks</a><a className="button" href={hrefs.plan("speaking")}>View plan and tests</a></div>;
  if (!talk) return <>{bar}<Panel title="Talk not found"><h3>This talk isn’t here.</h3><p className="muted">It may have been deleted, or this device hasn’t synced it yet.</p></Panel></>;

  const place = sk.talks.indexOf(talk), older = sk.talks[place - 1], newer = sk.talks[place + 1];
  const play = recording && url ? (at: number) => { const a = audio.current; if (!a) return; a.currentTime = Math.max(0, at - 0.3); void a.play().catch(() => undefined); } : null;
  const ask = () => void getFeedback(talk, goalFor(sk.talks, id), feedback);
  const busy = !!progress && progress.stage !== "failed";
  const counted = feedback && measuredPoints(feedback);
  const good = [...(feedback?.review?.good ?? []), ...(counted?.good ?? [])], improve = [...(feedback?.review?.improve ?? []), ...(counted?.improve ?? [])];
  return <>
    {bar}
    <Hero skill="speaking" cap={`Talk · ${monthDay(talk.on)}`} title={talk.title} acts={<>
      {recording && url ? <audio ref={audio} className="tk-audio" controls src={url} onLoadedMetadata={(e) => fixLength(e.currentTarget)} /> : <p className="muted tk-nosound">The recording isn’t on this device.</p>}
      <button onClick={() => onEdit(talk)}>Edit talk</button>
      {older && <a className="button" href={hrefs.talk(older.id)}>Older talk</a>}{newer && <a className="button" href={hrefs.talk(newer.id)}>Newer talk</a>}</>}>
      {clock(talk.seconds)} long · You gave it {talk.score}/10</Hero>
    {busy && <div className="panel tk-status" role="status"><strong>{progress.stage === "words" ? "Turning your talk into text" : "Reading what you said"}</strong><p className="muted">This usually takes under a minute. You can leave this page.</p></div>}
    {progress?.stage === "failed" && <div className="panel tk-status"><p className="error" role="alert">{progress.problem}</p>{(feedback || recording) && <div className="acts"><button onClick={ask}>Try again</button></div>}</div>}
    {!feedback?.review && !progress && <Panel title="Feedback" side={feedback ? "Counts only" : "Not asked for"}>
      <h3>{feedback ? "The written feedback is missing." : recording ? "Get feedback on this talk." : "Feedback needs the recording."}</h3>
      {feedback ? <p className="muted">Your words are saved, so asking again costs no voice credits.</p> : recording ? <SendNotice seconds={talk.seconds} /> : <p className="muted">Open this talk on the device you recorded it on.</p>}
      {(feedback || recording) && <div className="acts"><button className="primary" onClick={ask}>Get feedback</button></div>}</Panel>}
    {feedback && <>
      <div className="sk-pair">
        <Panel title="What went well" side={plural(good.length, "point")} className="tk-good">{good.length ? <Points sk={sk} points={good} onPlay={play} /> : <p className="muted">Nothing stood out this time.</p>}</Panel>
        <Panel title="What to improve" side="Start with the first">{improve.length ? <Points sk={sk} points={improve} steps onPlay={play} /> : <p className="muted">Nothing to fix from the counts.</p>}</Panel>
      </div>
      <Counts f={feedback} onPlay={play} />
      <Panel title="What you said" side={plural(feedback.measures.words, "word")}>
        <details><summary>Show the transcript</summary><ol className="tk-lines">{feedback.lines.map((l, i) => <li key={i}>{play ? <button className="link mono" aria-label={`Play from ${clock(l.at)}`} onClick={() => play(l.at)}>{clock(l.at)}</button> : <span className="mono">{clock(l.at)}</span>}<p><Said text={l.text} /></p></li>)}</ol></details>
        <p className="muted">Made by a machine, so a few words may be wrong and an um may be missed.</p>
      </Panel>
    </>}
  </>;
}

/** Chrome saves recordings without their length, and won't jump around in one until it has found the end. */
function fixLength(a: HTMLAudioElement) {
  if (Number.isFinite(a.duration)) return;
  a.addEventListener("durationchange", () => { a.currentTime = 0; }, { once: true });
  a.currentTime = 1e7;
}

function Counts({ f, onPlay }: { f: TalkFeedbackBody; onPlay: ((at: number) => void) | null }) {
  const m = f.measures, marks = measuredMarks(m);
  const rows: [string, string, string, string?][] = [
    ["Pace", `${pace(m)}`, "words a minute · aim for 120 to 160", marks.pace],
    ["Fillers", `${m.fillers}`, `um, uh or er · ${fillersPerMinute(m)} a minute, aim for under 5`, marks.fillers],
    ["Pauses", `${m.pauses}`, `between sentences · ${plural(m.stalls, "stop")} mid-sentence`, marks.pauses],
  ];
  return <Panel title="Counted from the recording" side={clock(m.seconds)}>
    <ul className="tk-counts">{rows.map(([name, n, about, mark]) => <li key={name} data-mark={mark}><span className="sk-cap">{name}</span><b>{n}</b><small>{about}</small></li>)}</ul>
    {(m.habits.length > 0 || m.longest) && <p className="muted">{m.habits.length > 0 && <>Said often: {m.habits.map((h) => `“${h.phrase}” ${h.count} times`).join(", ")}. Some of those may be fine. </>}
      {m.longest && <>Longest pause: {m.longest.seconds} seconds{onPlay ? <> at <button className="link" onClick={() => onPlay(Math.max(0, m.longest!.at - 2))}>{clock(m.longest.at)}</button></> : ` at ${clock(m.longest.at)}`}.</>}</p>}
  </Panel>;
}

/* ---------- over several talks ---------- */

const MARK_WORD: Record<Mark, string> = { weak: "Weak", ok: "OK", strong: "Strong" };
const Marks = ({ marks }: { marks: readonly Mark[] }) => <span className="tk-marks" aria-hidden="true">{marks.map((m, i) => <i key={i} data-mark={m} />)}</span>;

/** Every area at a glance, from the first talk with feedback. Opens on the weakest one. */
export function TalkRadar({ sk }: { sk: Sk }) {
  const [picked, pick] = useState<Area>();
  const talks = sk.talks.filter((t) => sk.feedback.has(t.id));
  if (!talks.length) return null;
  const { of, areas, past } = speakingRadar(talks.map((t) => sk.feedback.get(t.id)!));
  const weakest = areas.reduce((a, b) => ((b.score ?? 101) < (a.score ?? 101) ? b : a));
  const at = areas.find((a) => a.area === picked) ?? weakest;
  // The newest thing said about this area, good or bad.
  const said = [...talks].reverse().flatMap((talk) => {
    const f = sk.feedback.get(talk.id)!, counted = measuredPoints(f);
    const of = (list: Point[] = []) => list.find((p) => p.area === at.area);
    const lists = [[...(f.review?.improve ?? []), ...counted.improve], [...(f.review?.good ?? []), ...counted.good]];
    const point = at.mark === "strong" ? of(lists[1]) ?? of(lists[0]) : of(lists[0]) ?? of(lists[1]);
    return point ? [{ talk, point }] : [];
  })[0];
  return <Panel title="Speaking radar" side={of === 1 ? "From 1 talk" : `Last ${of} talks`} className="tk-radar">
    <div className="tk-radar-pair">
      <div>
        <RadarScope axes={areas.map((a) => ({ key: a.area, label: AREA_INFO[a.area].short, score: a.score, text: a.mark ? MARK_WORD[a.mark] : "—", tone: a.mark ?? "none" }))} past={past} rings={3} selected={at.area} onSelect={pick} />
        {past && <div className="ath-key"><span>● Now</span><span>◌ The talks before</span></div>}
      </div>
      <div aria-live="polite">
        <p className="sk-cap">{AREA_INFO[at.area].name}</p>
        <div className="tk-radar-mark"><strong data-mark={at.mark}>{at.mark ? MARK_WORD[at.mark] : "Not marked yet"}</strong><Marks marks={at.marks} /></div>
        {at.mark ? said ? <><p>{said.point.text}</p><p className="muted">From <a href={hrefs.talk(said.talk.id)}>{said.talk.title}</a></p></>
          : <p>{at.marks.length === 1 ? "This was marked in one talk" : `This was marked in ${at.marks.length} talks`}, with no comment written about it.</p>
          : <p>{at.area === "story" ? "Tell a short story in your next talk and it will be marked." : "Your next talk with feedback will fill this in."}</p>}
        {at.mark !== "strong" && <StepLink sk={sk} area={at.area} />}
        <p className="muted tk-radar-note">The inner ring is weak, the middle is OK and the edge is strong. Tap an area to see why.{of < TALKS_NEEDED && " It settles after three talks."}</p>
      </div>
    </div>
  </Panel>;
}

export function TraitPanels({ sk }: { sk: Sk }) {
  const judged = sk.talks.flatMap((t) => sk.feedback.get(t.id) ?? []);
  if (!judged.length) return null;
  const { of, strengths, weaknesses } = traits(judged);
  if (of < TALKS_NEEDED) return <Panel title="Strengths and weaknesses" side={`${of} of ${TALKS_NEEDED} talks`}><h3>{plural(TALKS_NEEDED - of, "more recording")} to go.</h3><p className="muted">One talk can be a fluke, so these are worked out once you have feedback on three.</p></Panel>;
  const row = (t: Trait, word: string, steps: boolean) => <li key={t.area}><div><strong>{AREA_INFO[t.area].name}</strong><small>{word} in {t.count} of {t.of}{t.trend === "up" ? " · getting better" : t.trend === "down" ? " · slipping lately" : ""}</small>{steps && <StepLink sk={sk} area={t.area} />}</div>
    <Marks marks={t.marks} /></li>;
  return <div className="sk-pair">
    <Panel title="Strengths" side={`Last ${of} talks`}>{strengths.length ? <ul className="sk-list">{strengths.map((t) => row(t, "Strong", false))}</ul> : <p className="muted">Nothing is strong every time yet.</p>}</Panel>
    <Panel title="Weaknesses" side={`Last ${of} talks`}>{weaknesses.length ? <ul className="sk-list">{weaknesses.map((t) => row(t, "Weak", true))}</ul> : <Aside title="Good news"><p>Nothing is weak often enough to list.</p></Aside>}</Panel>
  </div>;
}

export const deleteRecording = (talk: string) => media.items.where("owner").equals(talk).delete();
