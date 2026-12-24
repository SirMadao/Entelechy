import { reducedMotion } from "../motion";
import { NexusHud, warmHud } from "./NexusHud";
import { orbReady, warmOrb } from "./orbEngine";
import { prepare } from "../idle";
import { useWake } from "./NexusSettings";
import { motion } from "./motionBudget";
import { memo, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { createPortal, flushSync } from "react-dom";
import { describeAction, isLeave, nexusWorld, pickOne, saidFromUrl, splitWake, tidy, WAKE_WINDOW_MS, type NexusAction } from "../../../shared/src/nexus";
import { db, sync } from "../state";
import { getMeta, write } from "../db/write";
import { applyActions, askNexus, type NexusAnswer } from "../nexus/nexus";
import { noteAsked } from "../nexus/briefing";
import { readyCalendar } from "../nexus/calendar";
import { canSpeak, isEcho, listen, listenPrivacy, prepareSpeech, setVoicePrefs, speak, stopSpeaking, unlockSpeech, VOICE_KEY, type Listening, type VoicePrefs } from "../nexus/speech";
import { Mic, Orb as OrbView } from "./NexusOrb";
import { NexusSchedule } from "./NexusSchedule";
import { Source } from "./NexusSource";
import "./Nexus.css";
import "./NexusSmall.css";
import { travel } from "../nexus/travel";
import { Reply } from "./Reply";

// Interim words change rapidly. Reconcile the instrument only on a phase change.
const Orb=memo(OrbView);

/** Spoken turns show only controls, receipts and problems. */
type Turn = { key:number; said:string; answer:NexusAnswer; world:ReturnType<typeof nexusWorld>; spoken:boolean };
type Receipt = Awaited<ReturnType<typeof applyActions>>;
type Phase = "Ready"|"Listening"|"Thinking"|"Speaking";
const deletes = {
  workout:"athlete.delete", stretch:"athlete.delete", block:"block.delete",
  revision:"revision.delete", match:"sport.delete", result:"sport.delete", quote: "entry.delete"
} as const;

/** Answers "yes", "no" or "undo that" about the proposal on screen, or null when it was something else. */
/** What the proposals on screen can be told aloud, oldest first. */
interface ByVoice {
  turn:Turn;
  /** What still waits for a yes. */
  pending:NexusAction[];
  answer:(heard:string,latest:boolean)=>Promise<string|null>;
}
const YES=/^(?:yes|yeah|yep|yup|confirm|confirm (?:it|that|them|all)|save (?:it|that|them)|go ahead|do it|yes (?:confirm|save it|do it|go ahead))$/;
const NO=/^(?:no|nope|no thanks|cancel (?:it|that)|drop (?:it|that)|dont save (?:it|that))$/;
const UNDO=/^(?:undo|undo (?:that|it))$/;

function Proposal({ turn, voice, unsettled }: {turn:Turn; voice:RefObject<Map<Turn,ByVoice>>; unsettled:RefObject<Set<Turn>>}) {
  const {answer,world}=turn;
  const [kept,setKept]=useState(answer.actions);
  const [choices,setChoices]=useState(answer.choose);
  const [receipt,setReceipt]=useState<Receipt>();
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [undone,setUndone]=useState(false);
  const label=(a:NexusAction)=>describeAction(a,world);
  async function commit():Promise<boolean> {
    if(busy) return false;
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
      return true;
    } catch { setError("I couldn’t save that change, sir. Please try again."); return false; }
    finally { setBusy(false); }
  }
  useLayoutEffect(()=>{
    const all=voice.current;
    const answer=async (heard:string,latest:boolean)=>{
      const failed="I couldn’t save that change, sir. Please try again.";
      if(!receipt && choices?.length){
        const i=pickOne(heard,choices.map(label));
        if(i!==null){ setKept([...kept,choices[i]!]); setChoices(undefined); return "Ready to confirm, sir."; }
        if(NO.test(heard)){ setKept([]); setChoices(undefined); return "Dropped, sir."; }
      }
      if(!receipt && kept.length && !choices?.length){
        if(YES.test(heard)) return await commit() ? "Saved, sir." : failed;
        if(NO.test(heard)){ setKept([]); return "Dropped, sir."; }
      }
      if(latest && receipt?.saved.length && !undone && UNDO.test(heard)) return await commit() ? "Undone, sir." : failed;
      return null;
    };
    all.set(turn,{turn,pending:receipt||choices?.length?[]:kept,answer});
  });
  // Something here still needs Dan's eyes or hands, so Nexus won't close by itself.
  const open=!receipt ? kept.length>0 || !!choices?.length || answer.problems.length>0 || !!error : !!receipt.skipped.length || !!error;
  useLayoutEffect(()=>{
    const all=unsettled.current;
    if(open) all.add(turn);
    return ()=>{ all.delete(turn); };
  },[open,turn,unsettled]);
  useLayoutEffect(()=>{ const all=voice.current; return ()=>{ all.delete(turn); }; },[turn,voice]);
  if(turn.spoken && !kept.length && !choices?.length && !answer.problems.length && !receipt && !error) return null;
  return <article className="nx-turn">
    {!turn.spoken && <p className="nx-you">{turn.said}</p>}
    {!turn.spoken && <Reply text={answer.reply}/>}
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

const reviewRequest="nexus:read-review";

export function readWithNexus(text:string){
  window.dispatchEvent(new CustomEvent(reviewRequest,{detail:text}));
}

export function openNexus(said="") {
  location.hash="/nexus"+(said?"?said="+encodeURIComponent(said):"");
}

/** How long Nexus listens for a reply after it has spoken. */
const FOLLOW_UP_MS=20_000;
/** The same after opening something, when Dan is more likely to be reading than talking. */
const AFTER_MOVE_MS=8_000;
/** How long the small sign stays once there is nothing left to do. */
const SIGN_MS=4_000;
/** How long the page and Nexus take to fade into each other. Matches --nx-fade. */
const FADE_MS=180;
/** With nothing to say yet after this long, Nexus says it is looking. */
const FILLER_MS=1500;
const FILLERS=["One moment, sir.","Let me see, sir.","Just a moment, sir."];
let filler=0;

const HELPER_MS=5000;
/** Whether another window is in front, or comes to the front in the next few seconds. */
async function leftBehind(){
  for(const end=Date.now()+HELPER_MS;Date.now()<end;await new Promise(r=>setTimeout(r,200))) if(document.hidden || !document.hasFocus()) return true;
  return false;
}

export function Nexus() {
  const dialog=useRef<HTMLDialogElement>(null);
  const session=useRef(0);
  const mic=useRef<Listening|undefined>(undefined);
  const byVoice=useRef(new Map<Turn,ByVoice>());
  /** Nexus's last reply, so its own voice in the room isn't taken for an answer. */
  const answered=useRef("");
  const lastKey=useRef(0);
  /** Set while the closing fade runs: the timer that ends it if nothing else does. */
  const leaving=useRef(0);
  const unsettled=useRef(new Set<Turn>());
  const [review,setReview]=useState("");
  const [open,setOpen]=useState(false);
  /** A conversation without the full screen: a small sign over whatever Dan is on (D-097). */
  const [small,setSmall]=useState(false);
  const full=useRef(false);
  full.current=open;
  const sign=useRef<HTMLDivElement>(null);
  const [ready,setReady]=useState(false);
  const [unveiled,setUnveiled]=useState(false);
  const [painted,setPainted]=useState(false);
  const [identified,setIdentified]=useState(false);
  useEffect(()=>{
    // Prepared while the app is idle, so opening Nexus has nothing left to load.
    const cancel=warmOrb();
    // Not waited for: it may be asking Google for today's events.
    const forget=prepare(()=>{if(!document.querySelector("dialog.nx[open]"))void warmHud();});
    return ()=>{cancel();forget();};
  },[]);
  const [phase,setPhase]=useState<Phase>("Ready");
  const [input,setInput]=useState("");
  const [error,setError]=useState("");
  const [turns,setTurns]=useState<Turn[]>([]);
  const phone=/iPhone|iPod/i.test(navigator.userAgent);
  const log=useRef<HTMLDivElement>(null);
  // A dismissed wake prompt must not keep its follow-up window.
  const [wakeCycle,rearmWake]=useState(0);
  const [waiting,setWaiting]=useState(false);
  const waitFor=useRef(0);
  // On whenever Nexus's own microphone isn't, so "Hey Nexus" or "stop" can cut in while it talks.
  const wake=useWake(!(open||small)||waiting||phase!=="Listening",{
    onStop:()=>{ void talk(Date.now()+FOLLOW_UP_MS); },
    onWake:()=>{ reset(); setError(""); hear(); setInput(""); waitForDan(WAKE_WINDOW_MS); },
    onHeard:said=>{ setInput(said); if(waitFor.current) waitForDan(WAKE_WINDOW_MS); },
    onCommand:said=>{ hear(); void ask(said,true); }
  },wakeCycle);
  // Dan's chosen voice and speed (Settings → Nexus).
  useEffect(()=>{ void getMeta<VoicePrefs>(db,VOICE_KEY).then(setVoicePrefs).catch(()=>{}); },[]);
  /** "Hey Nexus" already has the microphone: wait this long for what Dan says. */
  function waitForDan(ms:number){
    clearTimeout(waitFor.current);
    waitFor.current=window.setTimeout(()=>{reset();finished();},ms+500);
    setWaiting(true);
    setPhase("Listening");
  }
  function reset(){
    clearTimeout(waitFor.current);
    waitFor.current=0;
    setWaiting(false);
    setReview("");
    session.current++;
    mic.current?.cancel();
    mic.current=undefined;
    stopSpeaking();
  }
  function close(){
    if(leaving.current) return;
    rearmWake(n=>n+1);
    putAway();
  }
  /** Closes without restarting "Hey Nexus", so it hears Dan straight away. */
  function putAway(){
    reset();
    setOpen(false);setSmall(false);
    if(location.hash==="#/nexus") history.replaceState(null,"","#/cockpit");
    // The page is back under Nexus already; what Nexus shows stays until it has faded.
    if(!dialog.current?.open || reducedMotion() || document.hidden) return clear();
    dialog.current.dataset.leaving="";
    leaving.current=window.setTimeout(clear,FADE_MS*3); // In case the fade never reports its end.
  }
  function clear(){
    clearTimeout(leaving.current);
    leaving.current=0;
    delete dialog.current?.dataset.leaving;
    dialog.current?.close();
    setUnveiled(false);setPainted(false);setIdentified(false);setReady(false); setTurns([]); setInput(""); setError(""); setPhase("Ready");
  }
  async function ask(raw:string,voice=false){
    const said=raw.trim();
    if(!said) return;
    reset();
    const id=session.current;
    setError(""); setInput(""); setPhase("Thinking");
    const spoken=voice&&canSpeak();
    // Sentences are spoken in turn as they arrive, without waiting for the whole reply.
    let speech=Promise.resolve();
    let begun=false;
    function sayNext(sentence:string){
      if(!spoken||session.current!==id) return;
      if(!begun) answered.current="";
      begun=true;
      answered.current+=" "+sentence;
      setPhase("Speaking");
      prepareSpeech(sentence);
      speech=speech.then(()=>session.current===id?speak(sentence):undefined).catch(()=>{});
    }
    const slow=setTimeout(()=>{
      if(begun||!spoken||session.current!==id) return;
      const line=FILLERS[filler++%FILLERS.length]!;
      prepareSpeech(line);
      speech=speech.then(()=>begun||session.current!==id?undefined:speak(line)).catch(()=>{});
    },FILLER_MS);
    try {
      const heard=tidy(said).replace(/,/g,"").replace(/ (?:nexus|sir)$/,"");
      const cards=[...byVoice.current.values()].sort((a,b)=>b.turn.key-a.turn.key);
      let settled:string|null=null;
      // If Nexus has just asked something else, a yes is meant for that.
      const asked=answered.current.trim().endsWith("?") && !cards.some(c=>c.turn.key===lastKey.current && c.turn.answer.actions.length+(c.turn.answer.choose?.length??0));
      if(!asked) for(const card of cards) if((settled=await card.answer(heard,card.turn.key===lastKey.current))) break;
      if(settled){
        if(session.current!==id) return;
        if(spoken){
          sayNext(settled);
          await speech;
          if(session.current===id) return void talk(Date.now()+FOLLOW_UP_MS);
        }
        return;
      }
      const open=cards.find(c=>c.pending.length);
      const [answer,records]=await Promise.all([askNexus(db,said,Date.now(),sayNext,open?.pending),db.records.toArray()]);
      if(answer.did) sync.soon();
      void noteAsked(db,said).catch(()=>{});
      if(session.current!==id) return;
      // The helper brings Vivaldi in front of Entelechy: that is the answer, so Nexus says nothing over it.
      if(answer.elsewhere && await leftBehind()) return session.current===id ? putAway() : undefined;
      if(session.current!==id) return;
      if(answer.move && answer.move!=="nexus"){
        if(begun) await speech;
        if(session.current!==id) return;
        putAway();
        // The next screen is what Dan wants to see, so the closing fade isn't waited for.
        if(leaving.current) flushSync(clear);
        const line=travel(answer.move) ?? answer.reply;
        return voice ? void tell(line,answer.end?0:answer.asks?FOLLOW_UP_MS:AFTER_MOVE_MS) : undefined;
      }
      // Something to look at, confirm or read needs the full screen.
      if(answer.move || !spoken || answer.actions.length || answer.choose?.length || answer.problems.length) show();
      // Drawn before Nexus speaks, so an instant "yes" always finds the proposal it answers.
      const key=++lastKey.current;
      flushSync(()=>setTurns(old=>[...(answer.replaces&&open?old.filter(t=>t!==open.turn):old),{key,said,answer,world:nexusWorld(records,Date.now()),spoken}]));
      if(spoken){
        if(!begun) sayNext(answer.reply);
        await speech;
        // A conversation: once Nexus has finished speaking, listen for the reply straight away.
        if(session.current===id) return answer.end ? (isLeave(said) ? close() : finished()) : void talk(Date.now()+FOLLOW_UP_MS);
      }
    } catch {
      if(session.current===id){setError("I couldn’t process that, sir. Please try again.");setInput(said);}
    } finally { clearTimeout(slow); if(session.current===id) setPhase("Ready"); }
  }
  /** Says a line over the screen just opened, then listens a moment for more. */
  async function tell(line:string,wait:number){
    if(!canSpeak()) return;
    const id=session.current;
    setSmall(true); setPhase("Speaking");
    answered.current=line;
    prepareSpeech(line);
    await speak(line).catch(()=>{});
    if(session.current!==id) return;
    if(wait) void talk(Date.now()+wait); else putAway();
  }
  /** The conversation is over: put Nexus away, unless something on screen still needs Dan. */
  function finished(){
    if(unsettled.current.size) setPhase("Ready");
    else close();
  }
  /** A schedule photo is being read: stop listening, show Thinking, then say what was found. */
  function readingPhoto(){
    reset();
    const id=session.current;
    setError(""); setInput(""); setPhase("Thinking");
    return (say:string)=>{
      if(session.current!==id) return;
      if(!say || !canSpeak()) return setPhase("Ready");
      setPhase("Speaking");
      void speak(say).catch(()=>{}).then(()=>{if(session.current===id)setPhase("Ready");});
    };
  }
  /** Dan has called Nexus: listen where they are, without covering the screen. */
  function hear(){
    if(leaving.current) flushSync(clear);
    if(!full.current) setSmall(true);
    readyCalendar();
  }
  function show(said="",voice=false){
    if(leaving.current) flushSync(clear);
    setSmall(false);
    // With the core already drawn there is nothing to cover: open straight onto it.
    if(!full.current && orbReady()){setReady(true);setIdentified(true);setUnveiled(true);}
    setOpen(true);
    // Fetched while Dan is still talking, so the answer never waits on Google.
    readyCalendar();
    if(said) void ask(said,voice);
  }
  /**
   * Listens once. After Nexus has spoken, `until` is when to stop waiting for
   * a reply. The microphone may close early, so it is opened again until
   * then; silence ends the conversation quietly rather than with an error.
   */
  async function talk(until=0){
    reset();
    unlockSpeech();
    const id=session.current;
    setInput(""); setError("");
    const wait=until?until-Date.now():WAKE_WINDOW_MS;
    if(wake.current?.hear(wait)) return waitForDan(wait);
    setPhase("Listening");
    try {
      const mode=await listenPrivacy();
      if(session.current!==id) return;
      const began=Date.now();
      const active=listen({onDevice:mode==="on-device",privacy:mode,...(until?{keepOpen:Math.max(1000,until-began)}:{}),onHeard:s=>{if(session.current===id)setInput(s);}});
      mic.current=active;
      const said=await active.result;
      if(session.current!==id) return;
      mic.current=undefined;
      const called=splitWake(said);
      const command=called.woke?called.command:said.trim();
      if(command && !isEcho(command,answered.current)) return void ask(command,true);
      if(called.woke) until=Date.now()+FOLLOW_UP_MS;
      if(until>Date.now()){
        // A microphone that closes at once is still busy with the last session: give it a moment.
        if(Date.now()-began<1000) await new Promise(done=>setTimeout(done,300));
        return session.current===id ? void talk(until) : undefined;
      }
      if(until) return finished();
      setError("I didn’t catch that, sir.");
    } catch(e) {
      if(session.current!==id) return;
      setError(e instanceof Error?e.message.replace(/, or type here| Type to Nexus instead\./gi,"").replace("tap the mic again","reopen Nexus"):"Microphone unavailable.");
    }
    mic.current=undefined;
    setPhase("Ready");
  }
  const live=useRef(false);
  live.current=(open||small) && phase!=="Ready";
  // Over open windows too, and gone by itself once there is nothing left to say.
  useLayoutEffect(()=>{
    if(!small || open) return;
    sign.current?.showPopover?.();
    // Escape puts Nexus away, unless it is for a window that is open under it.
    function escape(e:KeyboardEvent){if(e.key==="Escape" && !document.querySelector("dialog[open]"))close();}
    window.addEventListener("keydown",escape);
    return ()=>window.removeEventListener("keydown",escape);
  },[small,open]);
  useEffect(()=>{
    if(!small || phase!=="Ready") return;
    const t=setTimeout(close,SIGN_MS);
    return ()=>clearTimeout(t);
  },[small,phase]);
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
      // Already in a conversation: "Hey Nexus" was heard here as well as by the helper.
      if(live.current) return;
      hear();
      void talk();
    }
    function readReview(event:Event){
      const text=(event as CustomEvent<string>).detail;
      if(!text?.trim())return;
      reset();
      setInput(""); setError(""); setReview(text); setPhase("Speaking");
      show();
    }
    window.addEventListener(reviewRequest,readReview);
    const timer=setTimeout(route,0);
    window.addEventListener("hashchange",route);
    window.addEventListener("keydown",hotkey);
    return ()=>{
      window.removeEventListener(reviewRequest,readReview);
      clearTimeout(timer);
      window.removeEventListener("hashchange",route);
      window.removeEventListener("keydown",hotkey);
      clearTimeout(leaving.current);
      reset();
    };
  },[]);
  // Paint the lightweight title before native modal layout. No fixed timer.
  useLayoutEffect(()=>{
    if(!open)return;
    const page=document.querySelector<HTMLElement>(".frame");
    function cover(){
      if(!page || page.querySelector("dialog[open]"))return;
      page.style.setProperty("--covered-size",page.offsetHeight+"px");
      page.setAttribute("data-covered","");
    }
    // Hidden only once Nexus has faded in over it, or the page would vanish in one frame.
    let covering=0;
    if(reducedMotion() || document.hidden)cover();
    else covering=window.setTimeout(cover,FADE_MS*2);
    let frame=0;
    if(reducedMotion() || document.hidden)setReady(true);
    else frame=requestAnimationFrame(()=>{
      frame=requestAnimationFrame(()=>setReady(true));
    });
    function cancel(e:KeyboardEvent){if(!dialog.current?.open && e.key==="Escape")close();}
    function leave(){if(!dialog.current?.open && location.hash!=="#/nexus")close();}
    window.addEventListener("keydown",cancel);
    window.addEventListener("hashchange",leave);
    return ()=>{
      cancelAnimationFrame(frame);
      clearTimeout(covering);
      page?.removeAttribute("data-covered");
      page?.style.removeProperty("--covered-size");
      window.removeEventListener("keydown",cancel);
      window.removeEventListener("hashchange",leave);
    };
  },[open]);
  useLayoutEffect(()=>{
    if(!ready)return;
    dialog.current?.showModal();
    if(identified || reducedMotion() || document.hidden){setIdentified(true);return;}
    const hold=window.setTimeout(()=>setIdentified(true),motion.enter);
    return ()=>clearTimeout(hold);
  },[ready]);
  // The dialog owns playback, including cancellation. Never submit the review as a command.
  useEffect(()=>{
    if(!review || !dialog.current?.open)return;
    const id=session.current;
    async function read(){
      try {
        // Short phrases avoid a single long browser utterance cutting out.
        const phrases=review.split(/(?<=[.!?;])\s+|\n+/).flatMap(sentence=>
          sentence.match(/.{1,135}(?:\s+|$)|\S+/gu) ?? []);
        for(const [i,phrase] of phrases.entries()){
          if(id!==session.current)return;
          if(phrases[i+1])prepareSpeech(phrases[i+1]!);
          await speak(phrase.trim());
        }
      } catch {
        if(id===session.current)setError("I couldn’t read the review, sir. Please try again.");
      } finally {
        if(id===session.current){setPhase("Ready");setReview("");}
      }
    }
    void read();
  },[review,ready]);
  useEffect(()=>{if(log.current) log.current.scrollTop=log.current.scrollHeight;},[turns]);

  const title=open && !unveiled && !reducedMotion() ? <div className="nx-intro" data-reveal={painted && identified}
    onAnimationEnd={e=>{if(e.animationName==="nx-handoff")setUnveiled(true);}} aria-hidden="true">
    <div className="module-lock"><span>Nexus</span></div>
  </div> : null;
  return <>
    {phone && <button className="nx-launch" aria-label="Open Nexus" aria-haspopup="dialog" onClick={()=>{show();void talk();}}><Mic/></button>}
    {small && !open && createPortal(<div ref={sign} popover="manual" className="nx-small" role="group" aria-label="Nexus" data-phase={phase}>
      <button className="nx-small-open" title="Open the full Nexus screen" onClick={()=>show()}><i aria-hidden="true"/><strong role="status">{phase==="Ready"?"Nexus":phase}</strong>{(error||input) && <span>{error||input}</span>}</button>
      <button className="nx-small-close" aria-label="Close Nexus" onClick={close}>×</button>
    </div>,document.body)}
    {title && !ready && createPortal(<div className="nx-blackout" aria-hidden="true"/>,document.body)}
    {createPortal(<dialog aria-label="Nexus" className="nx" ref={dialog} data-phase={phase} data-waking={waiting}
      onAnimationEnd={e=>{if(e.animationName==="nx-leave"&&leaving.current)clear();}}
      onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget)close();}}>
      {ready && title}
      {ready && painted && identified && <NexusHud/>}
      <div className="nx-inner">
        <button className="nx-close" aria-label="Close Nexus" onClick={close}>Close <span aria-hidden="true">×</span></button>
        {/* Tapping the orb talks to Nexus again (always works, even without "Hey Nexus"). */}
        <button className="nx-orb-tap" title="Talk to Nexus" aria-label="Talk to Nexus" onClick={()=>{if(phase!=="Listening"||waiting)void talk();}}>{ready && <Orb phase={phase} onPaint={setPainted}/>}</button>
        <div className="nx-name" aria-label="Nexus">{"N.E.X.U.S".split("").map((c,i)=><span key={i}>{c}</span>)}</div>
        <div className="nx-phase" role="status">{review?<span>Weekly review</span>:!turns.length && <span>{phase === "Ready" ? "Tap the core to talk" : "At your service, sir."}</span>}{(phase!=="Ready"||turns.length>0) && <span>{phase==="Ready"&&turns.length?"Tap the core to talk":phase}</span>}</div>
        {review && <button onClick={close}>Stop reading</button>}
        {input && <p className="nx-heard">{input}</p>}
        {ready && <NexusSchedule disabled={phase==="Thinking"} onReading={readingPhoto}/>}
        <div ref={log} className="nx-log" aria-live="polite">
          {turns.map(turn=><Proposal key={turn.key} turn={turn} voice={byVoice} unsettled={unsettled}/>)}
        </div>
        {error && <p role="alert">{error}</p>}

      </div>
    </dialog>,document.body)}
  </>;
}
