import {useRef,useState} from "react";
import {db,sync} from "../state";
import {createPracticeItem} from "../db/practice";
import { MAX_PRACTICE_MIN, MIN_PRACTICE_MIN } from "../../../shared/src/practice";
import "./CockpitExtras.css";

/** Longer passages appear at once: a span per letter would be slow, and slow to read. */
const TYPED_LETTERS=400;

export function DailyWords({text}:{text:string}){
  if(text.length>TYPED_LETTERS) return <blockquote>“{text}”</blockquote>;
  return <blockquote aria-label={text}>“{Array.from(text).map((c,i)=>
    <span key={i} style={{animationDelay:i* Math.min(22,1400/text.length)+"ms"}}>{c}</span>)}”</blockquote>;
}

export function AddPractice({refresh}:{refresh:()=>Promise<void>}){
  const ref=useRef<HTMLDialogElement>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  return <>
    <button onClick={()=>{setError("");ref.current?.showModal()}}>Add practice item</button>
    <dialog className="quick-editor" ref={ref} aria-label="Add practice item">
      <form onSubmit={async e=>{
        e.preventDefault();
        const form=e.currentTarget;
        const data=new FormData(form);
        const value=String(data.get("words")).trim();
        if(!value)return setError("Enter a practice item.");
        setBusy(true);
        try {
          await createPracticeItem(db,{title:value,domain:data.get("activity")==="piano"?"piano":"chess",minutes:Number(data.get("minutes"))});
          sync.soon();
          form.reset();
          ref.current?.close();
          await refresh();
        } catch(err){setError(String(err));}
        finally {setBusy(false);}
      }}>
        <h2>Add practice item</h2>
          <label>Activity<select name="activity"><option value="chess">Chess</option><option value="piano">Piano</option></select></label>
          <label>Practice item<input name="words" required maxLength={80}/></label>
          <label>Suggested minutes<input name="minutes" type="number" required min={MIN_PRACTICE_MIN} max={MAX_PRACTICE_MIN} defaultValue="15"/></label>
        {error && <p role="alert">{error}</p>}
        <div className="row"><button className="primary" disabled={busy}>Save</button>
          <button type="button" onClick={()=>ref.current?.close()}>Cancel</button></div>
      </form>
    </dialog>
  </>;
}
