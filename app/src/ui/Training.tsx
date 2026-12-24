import { EmptyState } from "./Shell";
import { savedMode, saveMode } from "../planMode";
import "./Training.css";
import { useEffect, useRef, useState } from "react";
import {
  DEFAULT_ROUTINES, STRETCH_KINDS, routineAt, routineSeconds, streak, lastNumbers, exerciseNames,
  type Move, type StretchKind, type Workout, type WorkoutSet,
} from "../../../shared/src/athlete";
import { db, sync } from "../state";
import {
  setRoutine, logStretch, deleteAthleteLog, editWorkout, logWorkout, type AthleteData,
} from "../db/athlete";
import { Form, Remove, field, Num, Day, optional, stamp, today, dated } from "./SportForm";

import { preference, choice, Dial, Picker } from "./StretchGuide";
import { dayKey } from "../../../shared/src/day";
import type { Match } from "../../../shared/src/sport";
import { SESSIONS, session, targetFor, weekPlan, type PlanMode, type Session } from "../../../shared/src/plans";

const clock = (s: number) => Math.floor(s/60) + ":" + String(s%60).padStart(2,"0");

function Player({ kind, moves, close }: { kind: StretchKind; moves: Move[]; close: () => void }) {
  const [elapsed, setElapsed] = useState(0);
  const [start, setStart] = useState<number | null>(Date.now);
  // Schedule the next digit boundary from the actual start, avoiding drift on resume.
  const [,tick] = useState(0);
  const now = Date.now();
  const passed = elapsed + (start === null ? 0 : Math.max(0,now-start));
  const pos = routineAt(moves,passed);
  useEffect(() => {
    if (start === null || pos.done) return;
    const timeout = window.setTimeout(()=>tick(n=>n+1),1000-passed%1000);
    return ()=>window.clearTimeout(timeout);
  },[start,passed,pos.done]);
  // The screen stays on while a routine plays, so a phone does not lock mid-stretch.
  const playing = start !== null && !pos.done;
  useEffect(() => {
    if (!playing || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | undefined, over = false;
    const hold = () => {
      if (document.hidden) return; // The browser lets go when the app is hidden, so ask again on return.
      navigator.wakeLock.request("screen").then(got => { if (over) void got.release(); else lock = got; }, () => undefined);
    };
    hold();
    document.addEventListener("visibilitychange", hold);
    return () => { over = true; document.removeEventListener("visibilitychange", hold); void lock?.release(); };
  }, [playing]);
  const current=moves[pos.index];
  const remaining=routineSeconds(moves.slice(0,pos.index+1))-passed/1000;
  const [status,setStatus] = useState("");
  const sent = useRef(false);
  async function finish() {
    if (sent.current) return;
    sent.current = true;
    setStatus("Saving…");
    try { await logStretch(db,kind); sync.soon(); setStatus("Routine logged"); }
    catch { sent.current = false; setStatus("Retry"); }
  }
  useEffect(() => { if (pos.done) void finish(); }, [pos.done]);
  return <section className="panel ath-player">
    <h2>{kind} · {pos.done ? "Complete" : `Move ${pos.index+1} of ${moves.length}`}</h2>
    <strong>{moves[pos.index]?.name ?? "Routine complete"}</strong>
    {current && <Dial key={pos.index} move={current} kind={kind} left={remaining} deadline={start===null ? null : now+remaining*1000} time={clock(pos.secondsLeft)} paused={start===null} />}
    <progress key={start} aria-label="Routine progress" max="1" value={pos.progress} />
    {!pos.done && !status ? <>
      <p>Next · {moves[pos.index+1]?.name ?? "Finish"}</p>
      <button className="primary" onClick={() => {
        setElapsed(elapsed + (start===null ? 0 : Date.now()-start)); setStart(start === null ? Date.now() : null);
      }}>{start === null ? "Resume" : "Pause"}</button>
      {pos.index+1<moves.length && <button onClick={()=>{
        setElapsed(1000*routineSeconds(moves.slice(0,pos.index+1)));
        if(start!==null) setStart(Date.now());
      }}>Skip</button>}
      <button onClick={finish}>Tick off</button>
      <button onClick={close}>Stop</button>
    </> : status === "Retry" ? <button onClick={finish}>Retry</button> :
      <button disabled={status !== "Routine logged"} onClick={close}>{status} · Close</button>}
  </section>;
}

export function Stretches({ log, launch }: { log: AthleteData; launch:string }) {
  const [filter,filterBy]=useState<StretchKind|"both">("both");
  const initial=launch==="morning"||launch==="night"?launch:null;
  const [playing, play] = useState<{ kind:StretchKind; moves:Move[] } | null>(initial?{kind:initial,moves:log.routines[initial].moves}:null);
  const [kind, edit] = useState<StretchKind | null>(null);
  const [moves, setMoves] = useState<Move[]>([]);
  const [error, setError] = useState("");
  // Closed on a phone, so the night routine is not a long scroll below the morning one.
  const [small]=useState(()=>matchMedia("(max-width: 930px)").matches);
  const [guides,setGuides]=useState<Record<string,string>>({});
  if (playing) return <Player {...playing} close={() => play(null)} />;
  return <>
    {error && <p role="alert">{error}</p>}
    <div className="ath-row" role="group" aria-label="Routines">
      {(["both",...STRETCH_KINDS] as const).map(k=><button key={k} aria-pressed={filter===k} onClick={()=>filterBy(k)}>{k==="both"?"Both":k==="morning"?"Morning":"Night"}</button>)}
    </div>
    <div className={filter==="both"?"ath-grid":""}>{STRETCH_KINDS.filter(k=>filter==="both"||k===filter).map(k => {
      const routine = log.routines[k];
      const days = streak(log.events,k,today());
      return <section className="panel ath-routine" key={k}>
        <div className="panel-head"><h2>{k} stretches</h2><em>{days.doneNow ? "✓ Done today" : "+10 XP"}</em></div>
        <strong className="ath-number">{clock(routineSeconds(routine.moves))}</strong>
        <p>{routine.custom?"Custom":"Recommended"} · {routine.moves.length} moves · {days.current} day streak · Best {days.best}</p>
        <div className="ath-row"><button className="primary" onClick={() => play({ kind:k,moves:routine.moves })}>Start {k}</button>
          <button aria-description={k + " stretches"} onClick={() => { setGuides({}); edit(k); setMoves(routine.moves); }}>Edit routine</button>
          {!days.doneNow && <button aria-description={k + " stretches"} onClick={async () => {
            try { await logStretch(db,k); sync.soon(); setError(""); } catch { setError("Could not log routine. Please retry."); }
          }}>Mark done</button>}
        </div>
        <details className="ath-moves" open={!small}><summary>{routine.moves.length} moves in order</summary>
        {routine.moves.map((m,i) => <div className="ath-row ath-item" key={i}><span className="move-index" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>{m.name}<b>{clock(m.seconds)}</b></div>)}
        </details>
      </section>;
    })}</div>
    {kind && <Form title={"Edit " + kind + " routine"} close={() => edit(null)} save={async () => {
      await setRoutine(db,kind,moves);
      try {
        for(const m of moves) {
          const key=preference(kind,m.name);
          const v=guides[key];
          if(v!==undefined) localStorage.setItem(key,v);
        }
      } catch { setError("Routine saved. This device could not save guide choices."); }
    }}>
      <p>Recommended loads the routine Entelechy suggests for your day. Save to keep it.</p>
      <div className="ath-row">
        <button type="button" onClick={()=>setMoves([...DEFAULT_ROUTINES[kind]])}>Recommended · {clock(routineSeconds(DEFAULT_ROUTINES[kind]))}</button>
      </div>
      <p>{moves.length} moves · {clock(routineSeconds(moves))}. Guide choices apply to this name on this device.</p>
      <p>Keep movements comfortable. Stop if painful. Allow space for moving drills.</p>
      {moves.map((m,i) => <div className="ath-move" key={i}>
        <label>Move {i+1}<input required maxLength={40} value={m.name} onChange={e => setMoves(moves.map((x,j) => j===i ? {...x,name:e.target.value} : x))} /></label>
        <label>Seconds<input type="number" min={5} max={600} required value={m.seconds || ""} onChange={e => setMoves(moves.map((x,j) => j===i ? {...x,seconds:Number(e.target.value)} : x))} /></label>
        <button type="button" disabled={moves.length===1} aria-label={"Remove move " + (i+1)} onClick={() => setMoves(moves.filter((_,j) => j!==i))}>×</button>
        <div className="move-order">
          {[-1,1].map(step=><button type="button" key={step} disabled={!moves[i+step]} aria-label={"Move "+(i+1)+(step<0?" up":" down")}
            onClick={()=>{
              const next=[...moves];
              next.splice(i,1);
              next.splice(i+step,0,m);
              setMoves(next);
            }}>{step<0?"↑ Up":"↓ Down"}</button>)}
        </div>
        <Picker index={i} name={m.name} picked={guides[preference(kind,m.name)]??choice(preference(kind,m.name))}
          change={v=>setGuides({...guides,[preference(kind,m.name)]:v})}/>
      </div>)}
      <button type="button" disabled={moves.length>=30} onClick={() => setMoves([...moves,{name:"",seconds:30}])}>Add move</button>
    </Form>}
    <details className="panel"><summary>Stretch history · {log.stretches.length}</summary>
      {!log.stretches.length && <EmptyState>Complete a routine to see it here.</EmptyState>}
      {[...log.stretches].reverse().map(s => <div className="ath-row" key={s.id}>{dated(s.at)} · {s.kind}
        <Remove label="Delete entry" action={() => deleteAthleteLog(db,s.id)} /></div>)}
    </details>
  </>;
}

const showSet = (s: WorkoutSet) => [s.reps ? s.reps+" reps" : "", s.kg ? s.kg+" kg" : "", s.seconds ? clock(s.seconds) : ""].filter(Boolean).join(" · ");

function WorkoutEditor({ workout, log, close, plan, again }: { workout:Workout | null; log:AthleteData; close:()=>void; plan?:Session | undefined;
  /** An earlier workout to start a new one from. */ again?:Workout | undefined }) {
  const row = (set?: WorkoutSet) => ({ key:crypto.randomUUID(),set });
  const from = workout ?? again;
  const [exercises, change] = useState(() => plan ? plan.exercises.map(ex => ({
    key:crypto.randomUUID(), name:ex.name, sets:Array.from({length:targetFor(ex,log.workouts).sets},()=>row()),
  })) : (from?.exercises ?? [{name:"",sets:[]}]).map(ex => ({
    key:crypto.randomUUID(), name:ex.name, sets:ex.sets.length ? ex.sets.map(row) : [row()],
  })));
  return <Form title={workout ? "Edit workout" : "Log workout"} close={close} save={d => {
    const body = { title:field(d,"title"), at:stamp(d,workout?.at), ...optional(d,"minutes",true),
      exercises:exercises.map(ex => ({ name:ex.name.trim(), sets:ex.sets.map(s => {
        const kg = field(d,s.key+"kg"), seconds = field(d,s.key+"seconds");
        return { reps:Number(field(d,s.key)), ...(kg ? {kg:Number(kg)} : {}), ...(seconds ? {seconds:Number(seconds)} : {}) };
      }).filter(s => s.reps > 0 || s.seconds) })).filter(ex => ex.sets.length > 0 || !plan) };
    if (!body.exercises.some(ex => ex.sets.length)) throw new Error("Fill in at least one set.");
    return workout ? editWorkout(db,workout.id,body) : logWorkout(db,body);
  }}>
    <label>Workout name<input name="title" defaultValue={from?.title ?? plan?.title ?? "Home workout"} maxLength={60} /></label>
    {plan && <p className="muted">{plan.why}<br/>Warm-up · {plan.warmUp}<br/>Leave sets you skip empty.</p>}
    <Day at={workout?.at} /><Num name="minutes" label="Minutes (optional)" min={1} max={300} value={from?.minutes} />
    <datalist id="exercise-names">{exerciseNames(log.workouts).map(name => <option key={name}>{name}</option>)}</datalist>
    {exercises.map((ex,i) => {
      const update = (patch: Partial<typeof ex>) => change(exercises.map(x => x === ex ? {...x,...patch} : x));
      const previous = lastNumbers(log.workouts,ex.name,workout?.at,workout?.id);
      const planned = plan?.exercises.find(p => p.name === ex.name);
      return <fieldset key={ex.key}><legend>Exercise {i+1}</legend>
        <label>Exercise name<input required list="exercise-names" maxLength={60} value={ex.name} onChange={e => update({name:e.target.value})} /></label>
        {planned && <p className="ath-target"><b>{targetFor(planned,log.workouts).text}</b><br/>{planned.cue}{planned.perSide ? " Log reps for one side." : ""}</p>}
        {previous && <p>Last time · {previous.sets.map(showSet).join(" / ")}</p>}
        {ex.sets.map(({key,set}) => <div className="ath-set" key={key}>
          <Num name={key} label="Reps" max={1000} value={set?.reps} />
          <Num name={key+"kg"} label="kg" max={500} step="any" value={set?.kg} />
          <Num name={key+"seconds"} label="Hold (s)" min={1} max={3600} value={set?.seconds} />
          <button type="button" aria-label="Remove set" disabled={ex.sets.length===1} onClick={() => update({sets:ex.sets.filter(x => x.key!==key)})}>×</button>
        </div>)}
        <button type="button" disabled={ex.sets.length>=20} onClick={() => update({sets:[...ex.sets,row()]})}>Add set</button>
        {exercises.length>1 && <button type="button" onClick={() => change(exercises.filter(x => x!==ex))}>Remove exercise</button>}
      </fieldset>;
    })}
    <button type="button" disabled={exercises.length>=30} onClick={() => change([...exercises,{key:crypto.randomUUID(),name:"",sets:[row()]}])}>Add exercise</button>
  </Form>;
}

/** Shown at once; the rest open on request, so the log is not an endless scroll. */
const RECENT_WORKOUTS = 8;

const DAYS = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];

function WeekPanel({ log, matches, start }: { log:AthleteData; matches:readonly Match[]; start:(s:Session)=>void }) {
  const [mode, setMode] = useState<PlanMode>(savedMode);
  const week = weekPlan(log.workouts, today(), mode, matches.map(m => dayKey(m.at)));
  const pick = (m: PlanMode) => { setMode(m); saveMode(m); };
  return <section className="panel ath-plan">
    <div className="panel-head"><h2>Your week</h2>
      <div className="ath-row" role="group" aria-label="Plan mode">
        <button aria-pressed={mode==="normal"} onClick={() => pick("normal")}>Normal</button>
        <button aria-pressed={mode==="exam"} onClick={() => pick("exam")}>Exam weeks</button>
      </div></div>
    <p className="plan-brief">{week.next ? <>Today · <strong>{week.next.title}</strong> · {week.next.minutes} min. {week.reason}</> : week.reason}</p>
    {week.next && <button className="primary" onClick={() => start(week.next!)}>Start {week.next.title}</button>}
    <ol className="ath-week">{week.days.map(d => {
      const s = d.session ? session(d.session) : undefined;
      return <li key={d.dow} data-state={d.state} data-done={d.done}>
        <b>{DAYS[d.dow]}</b>
        <span>{d.done ? "✓ " : ""}{d.kind === "football" ? (s ? "Football, then " + s.title : "Football") : s ? s.title : "Rest"}</span>
        <small>{d.when}{s ? " · "+s.minutes+" min" : ""}</small>
      </li>;
    })}</ol>
    <details><summary>All sessions</summary>
      {SESSIONS.map(s => <div className="ath-row ath-item" key={s.id}><span><strong>{s.title}</strong> · {s.minutes} min<br/><span className="muted">{s.why}</span></span>
        <button aria-label={"Start "+s.title} onClick={() => start(s)}>Start</button></div>)}
      <p className="muted">Morning stretch every day (it starts the warm-up on 07:20 days), night stretch before bed. Football counts as a hard day. Stop any exercise that hurts; soreness the next day is normal, sharp pain is not.</p>
    </details>
  </section>;
}

export function Training({ log, launch, matches = [] }: { log:AthleteData; launch:string; matches?:readonly Match[] }) {
  // "Start my workout" opens today's planned session; on a rest day the week is shown instead.
  const [plan, setPlan] = useState<Session | undefined>(()=>launch==="today" ? weekPlan(log.workouts, today(), savedMode(), matches.map(m => dayKey(m.at))).next ?? undefined : undefined);
  const [editing, edit] = useState<Workout | null | undefined>(launch==="workout"||plan?null:undefined);
  const [again, repeat] = useState<Workout>();
  const weeks = streak(log.events,"workout",today());
  const recent = [...log.workouts].reverse();
  const entry = (w: Workout) => <article className="ath-item" id={"workout-"+w.id} key={w.id} tabIndex={-1}>
    <strong>{w.title || "Workout"} · {dated(w.at)} {w.minutes && " · "+w.minutes+" min"}</strong>
    {w.exercises.map((ex,i) => <div key={i}>{ex.name} · {ex.sets.map(showSet).join(" / ")}</div>)}
    <div className="ath-row"><button onClick={() => { setPlan(undefined); repeat(w); edit(null); }}>Log again</button><button onClick={() => edit(w)}>Edit workout</button><Remove label="Delete workout" action={() => deleteAthleteLog(db,w.id)} /></div>
  </article>;
  return <>
  <WeekPanel log={log} matches={matches} start={s => { repeat(undefined); setPlan(s); edit(null); }} />
  <section className="panel ath-history">
    <div className="panel-head"><h2>Workout log</h2><button className="primary" onClick={() => { repeat(undefined); setPlan(undefined); edit(null); }}>Log workout</button></div>
    <p>{weeks.current} week streak · Best {weeks.best} · +30 XP for each of your first two workouts a day</p>
    {!log.workouts.length && <EmptyState>Your logged workouts will appear here with each exercise and set.</EmptyState>}
    {recent.slice(0,RECENT_WORKOUTS).map(entry)}
    {recent.length > RECENT_WORKOUTS && <details><summary>Older workouts · {recent.length - RECENT_WORKOUTS}</summary>{recent.slice(RECENT_WORKOUTS).map(entry)}</details>}
    {editing !== undefined && <WorkoutEditor workout={editing} log={log} plan={editing === null ? plan : undefined} again={editing === null ? again : undefined} close={() => { edit(undefined); setPlan(undefined); }} />}
  </section>
  </>;
}
