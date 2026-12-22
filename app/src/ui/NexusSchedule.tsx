import { useEffect, useMemo, useRef, useState } from "react";
import { newId } from "../../../shared/src/ids";
import { planSchedule, type ScheduleRow } from "../../../shared/src/nexus";
import { db, sync } from "../state";
import { readSchedule, saveSchedule, sendToGoogle, undoSchedule, type ScheduleRead, type ScheduleSaved } from "../nexus/photo";
import { Source } from "./NexusSource";
import "./NexusSchedule.css";

const weekday=(day:string)=>day ? new Date(day+"T12:00:00Z").toLocaleDateString("en-GB",{weekday:"short",timeZone:"UTC"}) : "";

/** The rows read from a photo: Dan corrects or drops any, then confirms them all at once. */
function Check({read}:{read:ScheduleRead}){
  const [rows,setRows]=useState(read.rows);
  const [saved,setSaved]=useState<ScheduleSaved>();
  const [undone,setUndone]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const plan=useMemo(()=>planSchedule(rows,read.activities,read.blocks,read.events,newId),[rows,read]);
  const unfinished=rows.some(r=>plan.notes[r.key]?.problem);
  const change=(key:string,edit:Partial<ScheduleRow>)=>setRows(old=>old.map(r=>r.key===key?{...r,...edit,check:""}:r));
  async function run(work:()=>Promise<void>){
    if(busy) return;
    setBusy(true);setError("");
    try { await work(); void sendToGoogle(()=>sync.now()); }
    catch { setError("I couldn’t save that change, sir. Please try again."); }
    finally { setBusy(false); }
  }
  const count=saved?.blocks.length ?? plan.blocks.length;
  return <article className="nx-turn nx-schedule" aria-label="Schedule from photo">
    {read.note && <p>{read.note}</p>}
    {!rows.length && !saved && <p>{read.rows.length ? "Nothing left to add." : "I found nothing to add in that photo, sir."}</p>}
    {!saved && <ul>{rows.map(r=>{
      const note=plan.notes[r.key] ?? {};
      const say=note.problem ?? (note.duplicate ? "Already in Chronos, so it will be left out" : [r.check,note.warning,note.newActivity&&"New activity"].filter(Boolean).join(". "));
      return <li key={r.key} data-problem={!!note.problem} data-skip={!!note.duplicate}>
        <input className="nx-s-name" aria-label="Name" list="nx-activities" maxLength={40} value={r.title} disabled={busy} onChange={e=>change(r.key,{title:e.target.value})}/>
        <button aria-label={"Drop "+r.title} disabled={busy} onClick={()=>setRows(rows.filter(x=>x.key!==r.key))}>×</button>
        <div className="nx-s-when">
          <span className="mono">{weekday(r.day)}</span>
          <input type="date" aria-label={"Day of "+r.title} value={r.day} disabled={busy} onChange={e=>change(r.key,{day:e.target.value})}/>
          <input type="time" aria-label={"Start of "+r.title} value={r.start} disabled={busy} onChange={e=>change(r.key,{start:e.target.value})}/>
          <input type="time" aria-label={"End of "+r.title} value={r.end} disabled={busy} onChange={e=>change(r.key,{end:e.target.value})}/>
        </div>
        {(say||r.subject) && <small>{[r.subject,say].filter(Boolean).join(" · ")}</small>}
      </li>;
    })}</ul>}
    <datalist id="nx-activities">{read.activities.map(a=><option key={a.id} value={a.name}/>)}</datalist>
    {read.problems.map((p,i)=><small className="muted" key={i}>{p}</small>)}
    <Source source={read.source}/>
    {error && <p role="alert">{error}</p>}
    {saved ? <div className="nx-line" role="status">{undone ? "Undone" : `Added ${count} to Chronos`}
      {!undone && <span className="nx-s-after"><a href="#/chronos">Open Chronos</a>
        <button disabled={busy} onClick={()=>run(async()=>{await undoSchedule(db,saved);setUndone(true);})}>Undo</button></span>}
    </div> : count>0 && <button className="primary" disabled={busy||unfinished} onClick={()=>run(async()=>setSaved(await saveSchedule(db,plan)))}>
      {unfinished ? "Fix or drop the marked rows" : `Add ${count} to Chronos`}</button>}
  </article>;
}

/**
 * The camera button in Nexus (D-067). `onReading` runs when a photo is chosen
 * and returns what to call when it is read, with the line to say aloud.
 */
export function NexusSchedule({disabled,onReading}:{disabled:boolean;onReading:()=>(say:string)=>void}){
  const picker=useRef<HTMLInputElement>(null);
  const live=useRef(true);
  const reading=useRef(false);
  const [read,setRead]=useState<{id:number;data:ScheduleRead}>();
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  async function take(file:Blob|null|undefined){
    if(!file || reading.current) return;
    reading.current=true;
    setBusy(true);setError("");
    const done=onReading();
    let say="";
    try {
      const data=await readSchedule(db,file);
      if(!live.current) return;
      setRead(old=>({id:(old?.id??0)+1,data}));
      const n=data.rows.length;
      say=n ? `I read ${n} ${n===1?"entry":"entries"}, sir. Have a look before I add ${n===1?"it":"them"}.` : "I found nothing to add in that photo, sir.";
    } catch(e) {
      if(live.current) setError(e instanceof Error?e.message:"I couldn’t read that photo, sir.");
    } finally {
      reading.current=false;
      if(live.current){setBusy(false);done(say);}
    }
  }
  const latest=useRef(take);
  latest.current=take;
  const off=useRef(disabled);
  off.current=disabled;
  useEffect(()=>{
    live.current=true;
    const input=picker.current!;
    // Closing the photo picker sends "cancel" up to the dialog, which would close Nexus.
    const keep=(e:Event)=>e.stopPropagation();
    function paste(e:ClipboardEvent){
      const file=[...(e.clipboardData?.files??[])].find(f=>f.type.startsWith("image/"));
      if(!file || off.current) return;
      e.preventDefault();
      void latest.current(file);
    }
    input.addEventListener("cancel",keep);
    window.addEventListener("paste",paste);
    return ()=>{live.current=false;input.removeEventListener("cancel",keep);window.removeEventListener("paste",paste);};
  },[]);
  return <>
    <button className="nx-photo" disabled={disabled||busy} onClick={()=>picker.current?.click()}
      title="The photo is sent to Anthropic to be read, and not kept. You can also paste a screenshot.">
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.6"/></svg>
      {busy ? "Reading your schedule…" : "Photo of a schedule"}
    </button>
    <input ref={picker} type="file" accept="image/*" hidden aria-label="Schedule photo" onChange={e=>{
      const file=e.target.files?.[0];
      void take(file);
      e.target.value="";
    }}/>
    {error && <p role="alert">{error}</p>}
    {read && <Check key={read.id} read={read.data}/>}
  </>;
}
