import { useWake } from "./NexusSettings";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { describeAction, nexusWorld, saidFromUrl, type NexusAction } from "../../../shared/src/nexus";
import { db, sync } from "../state";
import { write } from "../db/write";
import { applyActions, askNexus, type NexusAnswer } from "../nexus/nexus";
import { canListen, listen, listenPrivacy, speak, stopSpeaking, type Listening, type ListenPrivacy } from "../nexus/speech";
import { Mic, Orb } from "./NexusOrb";
import { Source } from "./NexusSource";
import "./Nexus.css";

type Turn = { said:string; answer:NexusAnswer; world:ReturnType<typeof nexusWorld> };
type Receipt = Awaited<ReturnType<typeof applyActions>>;
type Phase = "Ready"|"Listening"|"Thinking"|"Speaking";
const deletes = {
  workout:"athlete.delete", stretch:"athlete.delete", block:"block.delete",
  revision:"revision.delete", match:"sport.delete", result:"sport.delete"
} as const;

function Proposal({ turn }: {turn:Turn}) {
  const {answer,world}=turn;
  const [kept,setKept]=useState(answer.actions);
  const [choices,setChoices]=useState(answer.choose);
  const [receipt,setReceipt]=useState<Receipt>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [undone,setUndone]=useState(false);
  const label=(a:NexusAction)=>describeAction(a,world);
  async function commit() {
    if(busy) return;
    setBusy(true);
    setError("");
    try {
      // Keep a batch atomic, including the outbox, even if a later write fails.
      await db.transaction("rw",db.records,db.outbox,db.meta,async ()=>{
        if(receipt) {
          for(const {type,ref} of receipt.saved) await write(db,deletes[type],ref,{});
          return;
        }
        return applyActions(db,kept);
      }).then(result=>{ if(result) setReceipt(result); else setUndone(true); });
      sync.soon();
    } catch { setError("I couldn’t save that change, sir. Please try again."); }
    finally { setBusy(false); }
  }
  return <article className="nx-turn">
    <p className="nx-you">{turn.said}</p>
    <p>{answer.reply}</p>
    <Source source={answer.source}/>
    {choices?.map((a,i)=><button key={i} onClick={()=>{setKept([...kept,a]);setChoices(undefined);}}>{label(a)}</button>)}
    {kept.map((a,i)=><div className="nx-line" key={i}>{label(a)}
      {!receipt && <button aria-label={"Drop "+label(a)} disabled={busy} onClick={()=>setKept(kept.filter((_,j)=>j!==i))}>×</button>}
    </div>)}
    {[...answer.problems,...(receipt?.skipped??[])].map((s,i)=><small className="muted" key={i}>Couldn't use: {s}</small>)}
    {error && <p role="alert">{error}</p>}
    {receipt ? <div className="nx-line" role="status">{undone?"Undone":receipt.saved.length?"Saved":"Nothing saved"}
      {!undone && receipt.saved.length>0 && <button disabled={busy} onClick={commit}>Undo</button>}
    </div> : kept.length>0 && !choices?.length && <button className="primary" disabled={busy} onClick={commit}>Confirm</button>}
  </article>;
}

export function openNexus(said="") {
  window.dispatchEvent(new CustomEvent("nexus:open",{detail:said}));
}

export function Nexus() {
  const dialog=useRef<HTMLDialogElement>(null);
  const session=useRef(0);
  const mic=useRef<Listening|undefined>(undefined);
  const [open,setOpen]=useState(false);
  const [phase,setPhase]=useState<Phase>("Ready");
  const [input,setInput]=useState("");
  const [error,setError]=useState("");
  const [turns,setTurns]=useState<Turn[]>([]);
  const [privacy,setPrivacy]=useState<ListenPrivacy>();
  const log=useRef<HTMLDivElement>(null);
  const [waiting,setWaiting]=useState(false);
  useWake(!open||waiting,{
    onWake:()=>{ show(); setInput(""); setWaiting(true); setPhase("Listening"); },
    onHeard:setInput,
    onCommand:said=>{ show(said,true); }
  });
  useEffect(()=>{
    if(!waiting) return;
    const timeout=setTimeout(()=>{setWaiting(false);setPhase("Ready");},8500);
    return ()=>clearTimeout(timeout);
  },[waiting]);
  function reset(){
    setWaiting(false);
    session.current++;
    mic.current?.cancel();
    mic.current=undefined;
    stopSpeaking();
  }
  function close(){
    reset();
    dialog.current?.close();
    setOpen(false); setTurns([]); setInput(""); setError(""); setPhase("Ready");
    if(location.hash==="#/nexus") history.replaceState(null,"","#/cockpit");
  }
  async function ask(raw:string,voice=false){
    const said=raw.trim();
    if(!said) return;
    reset();
    const id=session.current;
    setError(""); setInput(""); setPhase("Thinking");
    try {
      const [answer,records]=await Promise.all([askNexus(db,said),db.records.toArray()]);
      if(session.current!==id) return;
      setTurns(old=>[...old,{said,answer,world:nexusWorld(records,Date.now())}]);
      if(voice){
        setPhase("Speaking");
        await speak(answer.reply).catch(()=>{});
      }
    } catch {
      if(session.current===id){setError("I couldn’t process that, sir. Please try again.");setInput(said);}
    } finally { if(session.current===id) setPhase("Ready"); }
  }
  function show(said="",voice=false){
    setOpen(true);
    setPrivacy(canListen()?"browser-service":"none");
    if(said) void ask(said,voice);
  }
  async function talk(){
    if(waiting){setWaiting(false);setPhase("Ready");return;}
    if(mic.current){mic.current.stop();return;}
    const id=++session.current;
    setInput(""); setError(""); setPhase("Listening");
    try {
      const mode=await listenPrivacy();
      if(session.current!==id) return;
      setPrivacy(mode);
      const active=listen({onDevice:mode==="on-device",privacy:mode,onHeard:s=>{if(session.current===id)setInput(s);}});
      mic.current=active;
      const said=await active.result;
      if(session.current!==id) return;
      mic.current=undefined;
      if(said.trim()) return void ask(said,true);
      setError("I didn’t catch that, sir.");
    } catch(e) {
      if(session.current!==id) return;
      setError(e instanceof Error?e.message:"Microphone unavailable. Please type instead.");
    }
    mic.current=undefined;
    setPhase("Ready");
  }
  useEffect(()=>{
    function route(){
      const said=saidFromUrl(location.href);
      if(said || location.hash.split("?")[0]==="#/nexus"){
        const url=new URL(location.href);
        url.searchParams.delete("said");
        url.hash="/nexus";
        history.replaceState(null,"",url);
        show(said??"",!!said);
      } else if(dialog.current?.open) close();
    }
    const trigger=(e:Event)=>show((e as CustomEvent<string>).detail);
    const timer=setTimeout(route,0);
    window.addEventListener("hashchange",route);
    window.addEventListener("nexus:open",trigger);
    return ()=>{
      clearTimeout(timer);
      window.removeEventListener("hashchange",route);
      window.removeEventListener("nexus:open",trigger);
      reset();
    };
  },[]);
  useEffect(()=>{if(open)dialog.current?.showModal();},[open]);
  useEffect(()=>{if(log.current) log.current.scrollTop=log.current.scrollHeight;},[turns]);
  const busy=phase==="Thinking"||phase==="Speaking";
  return <>
    <button className="nx-launch" aria-label="Open Nexus" aria-haspopup="dialog" onClick={()=>show()}><Mic/></button>
    {open && createPortal(<dialog aria-label="Nexus" className="nx" ref={dialog} data-phase={phase}
      onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget)close();}}>
      <div className="nx-inner">
        <button className="nx-close" aria-label="Close Nexus" onClick={close}>×</button>
        <Orb listening={phase==="Listening"}/>
        <div className="nx-name" aria-label="Nexus">{"N.E.X.U.S".split("").map((c,i)=><span key={i} style={{animationDelay:i*65+"ms"}}>{c}</span>)}</div>
        <div className="nx-phase" role="status">{phase==="Ready"&&!turns.length?"At your service, sir.":phase}</div>
        <div ref={log} className="nx-log" aria-live="polite">
          {turns.map((turn,i)=><Proposal key={i} turn={turn}/>)}
        </div>
        {error && <p role="alert">{error}</p>}
        <form onSubmit={e=>{e.preventDefault();if(phase==="Ready")void ask(input);}}>
          <button type="button" className="nx-talk" disabled={busy||(!waiting&&(!privacy||privacy==="none"))}
            aria-label={phase==="Listening"?"Stop listening":"Tap to talk"} onClick={talk}><Mic/></button>
          <input aria-label="Ask Nexus" placeholder="Ask Nexus…" value={input} maxLength={1000}
            readOnly={phase!=="Ready"} onChange={e=>setInput(e.target.value)}/>
          <button className="primary" disabled={!input.trim()||phase!=="Ready"}>Send</button>
        </form>
        <small className="muted">{privacy==="none"?"Voice unavailable. Type a command.":privacy==="on-device"?"Speech recognised on this device.":privacy?"Tapping the mic may send audio to your browser’s speech service.":""}</small>
      </div>
    </dialog>,document.body)}
  </>;
}
