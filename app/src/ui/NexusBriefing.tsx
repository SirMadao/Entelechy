import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Briefing } from "../../../shared/src/nexus";
import { db } from "../state";
import { briefingMode, loadBriefing, markBriefing } from "../nexus/briefing";
import { canSpeak, speak, stopSpeaking } from "../nexus/speech";
import "./NexusBrief.css";

const CHECK_MS=60_000;
/** Lets the first sync finish before the day is described. */
const FIRST_CHECK_MS=3000;
const SHOWN_MS=25_000;

/** Nexus speaking first (D-066): the day ahead, what is about to start, and tomorrow. */
export function NexusBriefing(){
  const [briefing,setBriefing]=useState<Briefing|null>(null);
  const [aloud,setAloud]=useState(false);
  const showing=useRef(false);
  showing.current=!!briefing;

  useEffect(()=>{
    let live=true;
    let busy=false;
    async function check(){
      // Never over an open dialog, another Nexus card, or while the app is out of sight.
      const quiet=()=>!document.hidden && !showing.current && !document.querySelector("dialog[open],.nx-nudge,.review-offer");
      if(busy || !quiet()) return;
      busy=true;
      try {
        const mode=await briefingMode(db);
        const next=mode==="off" ? null : await loadBriefing(db);
        if(!live || !next || !quiet()) return;
        await markBriefing(db,next.id);
        setAloud(mode==="speak" && canSpeak());
        setBriefing(next);
      } catch { /* Optional: try again at the next check. */ }
      finally { busy=false; }
    }
    const first=setTimeout(check,FIRST_CHECK_MS);
    const timer=setInterval(check,CHECK_MS);
    document.addEventListener("visibilitychange",check);
    return ()=>{live=false;clearTimeout(first);clearInterval(timer);document.removeEventListener("visibilitychange",check);};
  },[]);

  useEffect(()=>{
    if(!briefing) return;
    let live=true;
    let timer=setTimeout(()=>setBriefing(null),SHOWN_MS);
    async function read(){
      window.removeEventListener("pointerdown",read);
      window.removeEventListener("keydown",read);
      if(!live || document.querySelector("dialog[open]")) return;
      clearTimeout(timer);
      await speak(briefing!.text).catch(()=>{});
      if(live) timer=setTimeout(()=>setBriefing(null),8000);
    }
    if(aloud){
      // Browsers keep a page silent until it has been clicked or typed in once.
      if(navigator.userActivation?.hasBeenActive) void read();
      else {
        window.addEventListener("pointerdown",read);
        window.addEventListener("keydown",read);
      }
    }
    return ()=>{
      live=false;
      clearTimeout(timer);
      window.removeEventListener("pointerdown",read);
      window.removeEventListener("keydown",read);
    };
  },[briefing,aloud]);

  if(!briefing) return null;
  return createPortal(<aside className="panel nx-briefing" aria-label="Nexus briefing">
    <button aria-label="Dismiss briefing" onPointerDown={e=>e.stopPropagation()} onClick={()=>{stopSpeaking();setBriefing(null);}}>×</button>
    <h2>Nexus</h2>
    <p role="status">{briefing.text}</p>
    {!aloud && canSpeak() && <button onClick={()=>setAloud(true)}>Read aloud</button>}
  </aside>,document.body);
}
