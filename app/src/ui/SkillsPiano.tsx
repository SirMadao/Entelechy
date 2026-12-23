/** Piano: the current piece, which bars need work, and two takes of the same bars to compare. */
import { useEffect, useRef, useState } from "react";
import { barsText, levelOf, MAX_BARS, MAX_NOTE, MAX_TITLE, shakyRuns, skillTrack, type PieceBody, type Saved } from "../../../shared/src/skills";
import { media, saveTake, type Take } from "../db/media";
import { deleteSkill, saveSkill } from "../db/skills";
import { db } from "../state";
import { Aside, dayOf, FirstTime, FormDialog, Hero, Panel, plural, SkillBar, StartButton, useBlobUrl, useMedia, type Sk } from "./SkillsParts";
import { NotebookPanel } from "./SkillsNotebook";

type Piece = Saved<PieceBody>;
const body = ({ title, from, bars, focus, bpm, cue }: PieceBody): PieceBody => ({ title, from, bars, focus, bpm, cue });
const length = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, "0")}`;

export function PianoPage({ sk }: { sk: Sk; q: URLSearchParams }) {
  const [editing, setEditing] = useState<Piece | "new" | null>(null);
  const [recording, setRecording] = useState(false);
  const takes = useMedia().filter((m): m is Take => m.kind === "take");
  const [piece, ...others] = sk.pieces;
  const track = skillTrack(sk.tracks, "piano");
  const last = sk.rows.find((r) => r.skill === "piano" && r.note);
  return <>
    <SkillBar skill="piano" name="Piano" />
    {piece ? <Hero skill="piano" cap={["Current piece", piece.from].filter(Boolean).join(" · ")} title={piece.title}
      acts={<><StartButton sk={sk} skill="piano" /><button onClick={() => setRecording(true)}>Record a take</button><button onClick={() => setEditing(piece)}>Edit piece</button></>}>
      {[piece.focus ? barsText(piece.focus) : "Choose the bars you are practising with Edit piece", last?.note].filter(Boolean).join(" · ")}</Hero>
      : <Hero skill="piano" cap={track ? `Level ${String(levelOf(track, sk.today).level).padStart(2, "0")}` : "First session"} title="What would you like to play?"
        acts={<><button className="primary" onClick={() => setEditing("new")}>Add first piece</button><button onClick={() => sk.start("piano")}>{`Start ${sk.minutesFor("piano")} min practice`}</button></>}>
        Add a piece by title. You can mark tricky bars as you learn them.</Hero>}
    {piece ? <div className="sk-pair"><PieceMap key={piece.id} sk={sk} piece={piece} /><Takes piece={piece} takes={takes.filter((t) => t.owner === piece.id)} onRecord={() => setRecording(true)} /></div>
      : <FirstTime sk={sk} skill="piano" kit="Keyboard" track={[["Pick a phrase", "Choose a few bars from a piece you like."], ["Listen back", "Record on this device and compare two takes once you have them."]]} />}
    {piece && <Panel title="Other pieces" side={<button onClick={() => setEditing("new")}>Add a piece</button>}>
      {others.length ? <ul className="sk-list">{others.map((p) => { const steady = [...p.bars].filter((b) => b === "s").length;
        return <li key={p.id}><div><strong>{p.title}</strong><small>{[p.from, `${steady} of ${plural(p.bars.length, "bar")} steady`].filter(Boolean).join(" · ")}</small></div>
          <button aria-label={`Open ${p.title}`} onClick={() => void sk.run(() => saveSkill(db, "piece.set", body(p), p.id))}>Open piece</button></li>; })}</ul>
        : <p className="muted">Other pieces you add wait here until you open them.</p>}</Panel>}
    <NotebookPanel sk={sk} skill="piano" />
    {editing && <PieceDialog sk={sk} piece={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
    {recording && piece && <RecordDialog piece={piece} onClose={() => setRecording(false)} />}
  </>;
}

const NEXT: Record<string, string> = { u: "k", k: "s", s: "u" };
const BAR_NAMES: Record<string, string> = { u: "untried", k: "shaky", s: "steady" };

function PieceMap({ sk, piece }: { sk: Sk; piece: Piece }) {
  const [draft, setDraft] = useState<string | null>(null);
  const bars = draft ?? piece.bars;
  const runs = shakyRuns(bars);
  const save = () => { const next = bars; if (next === piece.bars) return setDraft(null); void sk.run(() => saveSkill(db, "piece.set", { ...body(piece), bars: next }, piece.id)).then((ok) => { if (ok) setDraft(null); }); };
  return <Panel title="Piece map" side={plural(bars.length, "bar")}>
    <h3>{draft === null ? "Which bars need work?" : "Tap a bar to change it."}</h3>
    <ol className="sk-bars">{[...bars].map((b, i) => { const here = piece.focus && i + 1 >= piece.focus[0] && i + 1 <= piece.focus[1];
      return <li key={i} data-bar={b} data-here={here || undefined}>{draft === null ? <span aria-label={`Bar ${i + 1}, ${BAR_NAMES[b]}`}>{i + 1}</span>
        : <button aria-label={`Bar ${i + 1}, ${BAR_NAMES[b]}`} onClick={() => setDraft(bars.slice(0, i) + NEXT[b] + bars.slice(i + 1))}>{i + 1}</button>}</li>; })}</ol>
    <div className="sk-key"><span data-key="passed">Steady</span><span data-key="shaky">Shaky</span><span data-key="ahead">Untried</span>{piece.focus && <span data-key="here">Practising</span>}</div>
    {draft === null && (runs.length > 0 ? <Aside title={`Shaky · ${runs.slice(0, 3).map(barsText).join(", ")}`}><p>{piece.bpm && piece.bpm > 22 ? `Slow down to ${Math.round(piece.bpm * 0.9)} bpm, then try ${piece.bpm} bpm.` : "Slow down until it is even, then build the speed back up."}</p></Aside>
      : <Aside title="No shaky bars"><p>{bars.includes("u") ? "Try the next bars, then label how they went." : "Every bar is steady. Record a full take."}</p></Aside>)}
    <div className="acts">{draft === null ? <button onClick={() => setDraft(piece.bars)}>Edit bar labels</button> : <><button className="primary" onClick={save}>Save bar labels</button><button onClick={() => setDraft(null)}>Cancel</button></>}</div>
  </Panel>;
}

function Takes({ piece, takes, onRecord }: { piece: Piece; takes: Take[]; onRecord: () => void }) {
  const [playing, setPlaying] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  // Only takes of the same bars can be compared, so the newest take of the bars being practised sets the range.
  const range = piece.focus ?? takes[0]?.bars;
  const same = takes.filter((t) => range && t.bars[0] === range[0] && t.bars[1] === range[1]);
  const pair = same.slice(0, 2).reverse();
  const rest = takes.filter((t) => !pair.includes(t));
  return <Panel title="Compare recordings" side={range && barsText(range)}>
    {pair.length ? <ul className="sk-takes">{pair.map((t) => <TakeRow key={t.id} take={t} name={`take ${same.length - same.indexOf(t)}`} playing={playing === t.id} onPlay={setPlaying} />)}</ul>
      : <><h3>Record {range ? barsText(range).toLowerCase() : "a few bars"}.</h3><p className="muted">Record the same bars again on another day and hear what changed.</p></>}
    {pair.length === 1 && <p className="muted">Record these bars once more to compare the two.</p>}
    {piece.cue && <Aside title="Listening cue"><p>{piece.cue}</p></Aside>}
    <div className="acts"><button onClick={onRecord}>Record a take</button>{rest.length > 0 && <button aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Hide" : "Show"} {plural(rest.length, "other take")}</button>}</div>
    {all && <ul className="sk-takes">{rest.map((t) => <TakeRow key={t.id} take={t} name={`${barsText(t.bars)}, ${dayOf(t.at)}`} detail={barsText(t.bars)} playing={playing === t.id} onPlay={setPlaying} />)}</ul>}
    <p className="sk-local">Recordings stay on this device. They are not synced or in your export.</p>
  </Panel>;
}

function TakeRow({ take, name, detail, playing, onPlay }: { take: Take; name: string; detail?: string; playing: boolean; onPlay: (id: string | null) => void }) {
  const audio = useRef<HTMLAudioElement>(null);
  const url = useBlobUrl(take.blob);
  // One take at a time: starting another stops this one.
  useEffect(() => { const a = audio.current; if (!a) return; if (playing) void a.play().catch(() => onPlay(null)); else { a.pause(); a.currentTime = 0; } }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps
  return <li>
    <div><strong>{dayOf(take.at)}</strong><small>{[detail, take.bpm && `${take.bpm} bpm`].filter(Boolean).join(" · ") || "No tempo"}</small></div>
    <div className="sk-wave" aria-hidden="true">{take.peaks.map((p, i) => <i key={i} style={{ height: `${Math.max(6, p * 100)}%` }} />)}</div>
    <span className="mono">{length(take.seconds)}</span>
    <button aria-label={`${playing ? "Stop" : "Play"} ${name}`} disabled={!url} onClick={() => onPlay(playing ? null : take.id)}>{playing ? "Stop" : detail ? "Play" : `Play ${name}`}</button>
    <button className="sk-x" aria-label={`Delete ${name}`} onClick={() => { if (window.confirm("Delete this recording? It is only on this device, so it can’t be brought back.")) void media.items.delete(take.id); }}>Delete</button>
    <audio ref={audio} src={url} onEnded={() => onPlay(null)} />
  </li>;
}

const whole = (text: string, min: number, max: number) => { const n = Number(text); return text.trim() && Number.isInteger(n) && n >= min && n <= max ? n : null; };

function PieceDialog({ sk, piece, onClose }: { sk: Sk; piece: Piece | null; onClose: () => void }) {
  const [title, setTitle] = useState(piece?.title ?? "");
  const [from, setFrom] = useState(piece?.from ?? "");
  const [count, setCount] = useState(String(piece?.bars.length ?? 12));
  const [first, setFirst] = useState(String(piece?.focus?.[0] ?? (piece ? "" : 1)));
  const [last, setLast] = useState(String(piece?.focus?.[1] ?? (piece ? "" : 4)));
  const [bpm, setBpm] = useState(String(piece?.bpm ?? ""));
  const [cue, setCue] = useState(piece?.cue ?? "");
  const bars = whole(count, 1, MAX_BARS);
  const a = bars && whole(first, 1, bars), b = bars && a && whole(last, a, bars);
  const noRange = !first.trim() && !last.trim();
  const tempo = whole(bpm, 20, 300);
  const problem = !bars ? `Give a number of bars from 1 to ${MAX_BARS}.` : !noRange && !b ? `The bars you are practising need to be between 1 and ${bars}, first to last.` : bpm.trim() && !tempo ? "Give a tempo from 20 to 300 bpm, or leave it empty." : "";
  return <FormDialog title={piece ? "Edit piece" : "Add a piece"} ready={!!title.trim() && !problem} onClose={onClose}
    save={() => sk.run(() => saveSkill(db, "piece.set", { title: title.trim(), from: from.trim(), bars: (piece?.bars ?? "").slice(0, bars!).padEnd(bars!, "u"), focus: a && b ? [a, b] : null, bpm: tempo, cue: cue.trim() }, piece?.id))}
    remove={piece ? { text: "Delete piece", ask: `Delete ${piece.title}? Its recordings on this device go too.`, go: async () => { const ok = await sk.run(() => deleteSkill(db, piece.id)); if (ok) await media.items.where("owner").equals(piece.id).delete(); return ok; } } : undefined}>
    <label>Title<input autoFocus maxLength={MAX_TITLE} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
    <label>Where it is from (optional)<input maxLength={MAX_TITLE} placeholder="A film, a book or a composer" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
    <div className="sk-fields"><label>How many bars<input inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} /></label>
      <label>Practising from bar<input inputMode="numeric" value={first} onChange={(e) => setFirst(e.target.value)} /></label><label>To bar<input inputMode="numeric" value={last} onChange={(e) => setLast(e.target.value)} /></label>
      <label>Target tempo (bpm)<input inputMode="numeric" value={bpm} onChange={(e) => setBpm(e.target.value)} /></label></div>
    <label>What to listen for (optional)<input maxLength={MAX_NOTE} value={cue} onChange={(e) => setCue(e.target.value)} /></label>
    {problem && <p className="error">{problem}</p>}
  </FormDialog>;
}

const MAX_TAKE_MS = 5 * 60_000;
/** The microphone is asked for only when Dan presses Record, and let go as soon as he stops. */
function RecordDialog({ piece, onClose }: { piece: Piece; onClose: () => void }) {
  const [from, to] = piece.focus ?? [1, piece.bars.length];
  const [bpm, setBpm] = useState(String(piece.bpm ?? ""));
  const [first, setFirst] = useState(String(from));
  const [last, setLast] = useState(String(to));
  const [state, setState] = useState<"ready" | "asking" | "recording">("ready");
  const [take, setTake] = useState<{ blob: Blob; seconds: number } | null>(null);
  const [problem, setProblem] = useState("");
  const [seconds, setSeconds] = useState(0);
  const live = useRef<{ recorder: MediaRecorder; stop: () => void } | null>(null);
  const url = useBlobUrl(take?.blob);
  const shut = useRef(false);
  useEffect(() => { shut.current = false; return () => { shut.current = true; live.current?.stop(); }; }, []);
  const a = whole(first, 1, piece.bars.length), b = a && whole(last, a, piece.bars.length);

  async function record() {
    setProblem("");
    setState("asking");
    try {
      const sound = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const free = () => sound.getTracks().forEach((t) => t.stop());
      if (shut.current) return free();
      const recorder = new MediaRecorder(sound);
      const parts: Blob[] = [];
      const began = Date.now();
      const tick = setInterval(() => { setSeconds(Math.floor((Date.now() - began) / 1000)); if (Date.now() - began > MAX_TAKE_MS) stop(); }, 250);
      const stop = () => { clearInterval(tick); if (recorder.state !== "inactive") recorder.stop(); free(); live.current = null; };
      recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      recorder.onstop = () => { stop(); if (shut.current) return; setTake({ blob: new Blob(parts, { type: recorder.mimeType }), seconds: (Date.now() - began) / 1000 }); setState("ready"); };
      live.current = { recorder, stop };
      setTake(null);
      setSeconds(0);
      recorder.start();
      setState("recording");
    } catch (err) {
      setState("ready");
      setProblem(err instanceof DOMException && err.name === "NotAllowedError" ? "The microphone is blocked. Allow it for this site in your browser’s settings, then try again." : "No microphone could be used on this device.");
    }
  }
  return <FormDialog title="Record a take" saveText="Save take" ready={!!take && state === "ready" && !!b} onClose={onClose}
    save={async () => { try { await saveTake(piece.id, take!.blob, { bars: [a!, b as number], bpm: whole(bpm, 20, 300), seconds: take!.seconds }); return true; } catch { return false; } }}>
    <p className="muted">{piece.title}. The recording stays on this device.</p>
    <div className="sk-fields"><label>From bar<input inputMode="numeric" value={first} onChange={(e) => setFirst(e.target.value)} /></label><label>To bar<input inputMode="numeric" value={last} onChange={(e) => setLast(e.target.value)} /></label>
      <label>Tempo you play at (bpm)<input inputMode="numeric" value={bpm} onChange={(e) => setBpm(e.target.value)} /></label></div>
    <div className="sk-record">{state === "recording" ? <button type="button" className="primary" onClick={() => live.current?.stop()}>Stop recording</button>
      : <button type="button" className={take ? "" : "primary"} disabled={state === "asking"} onClick={() => void record()}>{take ? "Record again" : "Start recording"}</button>}
      <span className="mono" role="status">{state === "recording" ? `Recording ${length(seconds)}` : state === "asking" ? "Waiting for the microphone" : take ? `Recorded ${length(take.seconds)}` : "Up to 5 minutes"}</span></div>
    {take && url && <audio controls src={url} />}
    {!b && <p className="error">Choose bars between 1 and {piece.bars.length}.</p>}
    {problem && <p className="error" role="alert">{problem}</p>}
  </FormDialog>;
}
