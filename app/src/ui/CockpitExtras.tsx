import {useRef,useState} from "react";
import {db,sync} from "../state";
import {addQuote,createPracticeItem} from "../db/practice";
import "./CockpitExtras.css";

export function DailyWords({text}:{text:string}){
  return <blockquote aria-label={text}>“{Array.from(text).map((c,i)=>
    <span key={i} style={{animationDelay:i* Math.min(22,1400/text.length)+"ms"}}>{c}</span>)}”</blockquote>;
}

export function Capture({kind,refresh}:{kind:"quote"|"practice item";refresh:()=>Promise<void>}){
  const ref=useRef<HTMLDialogElement>(null);
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const quote=kind==="quote";
  return <>
    <button onClick={()=>{setError("");ref.current?.showModal()}}>Add {kind}</button>
    <dialog className="quick-editor" ref={ref} aria-label={"Add "+kind}>
      <form onSubmit={async e=>{
        e.preventDefault();
        const form=e.currentTarget;
        const data=new FormData(form);
        const value=String(data.get("words")).trim();
        if(!value)return setError("Enter a "+kind+".");
        setBusy(true);
        try {
          if(quote) await addQuote(db,{text:value,author:String(data.get("author"))});
          else await createPracticeItem(db,{title:value,domain:data.get("activity")==="piano"?"piano":"chess",minutes:Number(data.get("minutes"))});
          sync.soon();
          form.reset();
          ref.current?.close();
          await refresh();
        } catch(err){setError(String(err));}
        finally {setBusy(false);}
      }}>
        <h2>Add {kind}</h2>
        {quote ? <>
          <label>Quote<textarea name="words" required maxLength={500}/></label>
          <label>Author (optional)<input name="author" maxLength={80}/></label>
        </> : <>
          <label>Activity<select name="activity"><option value="chess">Chess</option><option value="piano">Piano</option></select></label>
          <label>Practice item<input name="words" required maxLength={80}/></label>
          <label>Minutes<input name="minutes" type="number" required min="1" max="120" defaultValue="15"/></label>
        </>}
        {error && <p role="alert">{error}</p>}
        <div className="row"><button className="primary" disabled={busy}>Save</button>
          <button type="button" onClick={()=>ref.current?.close()}>Cancel</button></div>
      </form>
    </dialog>
  </>;
}
