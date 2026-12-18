import { reducedMotion } from "../motion";
import { NexusHud } from "./NexusHud";
import { useWake } from "./NexusSettings";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { describeAction, nexusWorld, saidFromUrl, type NexusAction } from "../../../shared/src/nexus";
import { db, sync } from "../state";
import { getMeta, write } from "../db/write";
import { applyActions, askNexus, type NexusAnswer } from "../nexus/nexus";
import { listen, listenPrivacy, setVoicePrefs, speak, stopSpeaking, VOICE_KEY, type Listening, type VoicePrefs } from "../nexus/speech";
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

function Reply({text, spoken}:{text:string; spoken:number|null}){
  // While Nexus speaks, the text appears word by word with the voice.
  return <p>{spoken===null || reducedMotion() ? text : text.slice(0,spoken)}</p>;
}

function Proposal({ turn, spoken }: {turn:Turn; spoken:number|null}) {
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
    <Reply text={answer.reply} spoken={spoken}/>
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
  location.hash="/nexus"+(said?"?said="+encodeURIComponent(said):"");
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
  const [spoken,setSpoken]=useState<number|null>(null);
  const phone=/iPhone|iPod/i.test(navigator.userAgent);
  const log=useRef<HTMLDivElement>(null);
  const [waiting,setWaiting]=useState(false);
  useWake(!open||waiting||phase==="Ready",{
    onWake:()=>{ setError(""); show(); setInput(""); setWaiting(true); setPhase("Listening"); },
    onHeard:setInput,
    onCommand:said=>{ show(said,true); }
  });
  // Dan's chosen voice and speed (Settings → Nexus).
  useEffect(()=>{ void getMeta<VoicePrefs>(db,VOICE_KEY).then(setVoicePrefs).catch(()=>{}); },[]);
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
        // Voices without word events keep the whole reply on screen.
        await speak(answer.reply,{onWord:setSpoken,onEnd:()=>setSpoken(null)}).catch(()=>{});
      }
    } catch {
      if(session.current===id){setError("I couldn’t process that, sir. Please try again.");setInput(said);}
    } finally { if(session.current===id) setPhase("Ready"); }
  }
  function show(said="",voice=false){
    setOpen(true);
    if(said) void ask(said,voice);
  }
  async function talk(){
    reset();
    const id=session.current;
    setInput(""); setError(""); setPhase("Listening");
    try {
      const mode=await listenPrivacy();
      if(session.current!==id) return;
      const active=listen({onDevice:mode==="on-device",privacy:mode,onHeard:s=>{if(session.current===id)setInput(s);}});
      mic.current=active;
      const said=await active.result;
      if(session.current!==id) return;
      mic.current=undefined;
      if(said.trim()) return void ask(said,true);
      setError("I didn’t catch that, sir.");
    } catch(e) {
      if(session.current!==id) return;
      setError(e instanceof Error?e.message.replace(/, or type here| Type to Nexus instead\./gi,"").replace("tap the mic again","reopen Nexus"):"Microphone unavailable.");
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
        if(!said)void talk();
      } else if(dialog.current?.open) close();
    }
    // Ctrl+Alt+N opens Nexus and listens. The Windows helper presses it after
    // bringing Entelechy to the front on "Hey Nexus" (nexus-helper.cmd).
    function hotkey(e:KeyboardEvent){
      if(!e.ctrlKey||!e.altKey||e.shiftKey||e.metaKey||e.code!=="KeyN"||e.repeat) return;
      e.preventDefault();
      show();
      void talk();
    }
    const timer=setTimeout(route,0);
    window.addEventListener("hashchange",route);
    window.addEventListener("keydown",hotkey);
    return ()=>{
      clearTimeout(timer);
      window.removeEventListener("hashchange",route);
      window.removeEventListener("keydown",hotkey);
      reset();
    };
  },[]);
  useEffect(()=>{if(open)dialog.current?.showModal();},[open]);
  useEffect(()=>{if(log.current) log.current.scrollTop=log.current.scrollHeight;},[turns]);

  return <>
    {phone && <button className="nx-launch" aria-label="Open Nexus" aria-haspopup="dialog" onClick={()=>{show();void talk();}}><Mic/></button>}
    {open && createPortal(<dialog aria-label="Nexus" className="nx" ref={dialog} data-phase={phase}
      onPointerMove={e=>{
        if(e.pointerType!=="mouse" || reducedMotion())return;
        e.currentTarget.style.setProperty("--nx-x", (e.clientX/innerWidth-.5)*20+"px");
        e.currentTarget.style.setProperty("--nx-y", (e.clientY/innerHeight-.5)*14+"px");
      }} onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget)close();}}>
      <NexusHud/>
      <div className="nx-inner">
        <button className="nx-close" aria-label="Close Nexus" onClick={close}>×</button>
        <Orb phase={phase}/>
        <div className="nx-name" aria-label="Nexus">{"N.E.X.U.S".split("").map((c,i)=><span key={i} style={{animationDelay:i*65+"ms"}}>{c}</span>)}</div>
        <div className="nx-phase" role="status">{!turns.length && <span>At your service, sir.</span>}{(phase!=="Ready"||turns.length>0) && <span>{phase}</span>}</div>
        {input && <p className="nx-heard">{input}</p>}
        <div ref={log} className="nx-log" aria-live="polite">
          {turns.map((turn,i)=><Proposal key={i} turn={turn} spoken={i===turns.length-1 ? spoken : null}/>)}
        </div>
        {error && <p role="alert">{error}</p>}

      </div>
    </dialog>,document.body)}
  </>;
}
