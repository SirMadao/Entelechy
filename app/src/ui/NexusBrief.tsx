import { createPortal } from "react-dom";
import { useEffect, useState } from "react";
import type { Nudge } from "../../../shared/src/nexus";
import { db } from "../state";
import { loadWeekFacts, loadNudges, markNudgeShown } from "../nexus/week";
import { languageLayerOn, weeklyReview } from "../nexus/nexus";
import { Source } from "./NexusSource";
import { openNexus, readWithNexus } from "./Nexus";
import { canSpeak } from "../nexus/speech";
import { addDays, londonInstant } from "../../../shared/src/chronos";
import "./NexusBrief.css";

type Review=Awaited<ReturnType<typeof weeklyReview>>;
// Reuse an identical review across Cockpit visits, including simultaneous mounts.
let cache: {key:string; review:Promise<Review>} | undefined;
async function reviewFor(day:string) {
  const facts=await loadWeekFacts(db);
  const key=JSON.stringify([day,await languageLayerOn(db),facts]);
  if(cache?.key===key) return cache.review;
  const review=weeklyReview(db,facts);
  cache={key,review};
  try {return await review;}
  catch (error){if(cache?.review===review) cache=undefined;throw error;}
}

const promptKey="entelechy.weeklyReview.dismissed";
let dismissed="";

function ReviewPlayback({day,review}:{day:string;review:Review}){
  const sunday=new Date(day+"T12:00:00Z").getUTCDay()===1 ? addDays(day,-1) : day;
  const [offer,setOffer]=useState(false);
  useEffect(()=>{
    try { if(localStorage.getItem(promptKey)===sunday) return; } catch { /* In-memory fallback. */ }
    if(dismissed===sunday || !canSpeak()) return;
    const start=londonInstant(sunday,20*60);
    const end=londonInstant(addDays(sunday,2),0);
    let timer:number;
    function check(){
      window.clearTimeout(timer);
      if(dismissed===sunday)return;
      const now=Date.now();
      const eligible=now>=start && now<end;
      setOffer(eligible && !document.hidden && !document.querySelector("dialog[open]"));
      if(now<end) timer=window.setTimeout(check,now<start?start-now:Math.min(end-now,15000));
    }
    check();
    document.addEventListener("visibilitychange",check);
    return ()=>{window.clearTimeout(timer);document.removeEventListener("visibilitychange",check);};
  },[sunday]);
  function dismiss(){
    dismissed=sunday;
    try {localStorage.setItem(promptKey,sunday);} catch { /* Dismiss for this visit. */ }
    setOffer(false);
  }
  function play(){
    dismiss();
    readWithNexus(review.written || review.lines.join(" "));
  }
  if(!canSpeak())return null;
  return <>
    {offer && createPortal(<aside className="panel review-offer" aria-label="Nexus weekly review">
      <h2>Nexus</h2>
      <p role="status">Shall I read your weekly review, sir?</p>
      <div className="row">
          <button className="primary" onClick={play}>Read aloud</button>
          <button onClick={dismiss}>Not now</button>
      </div>
    </aside>, document.body)}
    <button className="review-play" onClick={play}>Read weekly review aloud</button>
  </>;
}

export function NexusBrief({day}:{day:string}){
  const [review,setReview]=useState<Review>();
  const [failed,setFailed]=useState(false);
  const [nudge,setNudge]=useState<Nudge>();
  const due=new Date(day+"T12:00:00Z").getUTCDay()<=1;
  useEffect(()=>{
    let live=true;
    if(due) void reviewFor(day).then(r=>{if(live)setReview(r);}).catch(()=>{if(live)setFailed(true);});
    async function check(){
      const [next]=await loadNudges(db);
      if(live && next && !document.hidden && !document.querySelector("dialog[open],.nx-briefing")) setNudge(next);
    }
    const poll=()=>void check().catch(()=>{ /* Optional while the database is unavailable. */ });
    poll();
    const timer=setInterval(poll,15*60_000);
    return ()=>{live=false;clearInterval(timer);};
  },[day,due]);
  useEffect(()=>{
    if(!nudge) return;
    void markNudgeShown(db,nudge.id).catch(()=>setNudge(undefined));
    const timeout=setTimeout(()=>setNudge(undefined),12000);
    return ()=>clearTimeout(timeout);
  },[nudge]);
  return <>
    {due && <section className="panel nx-review" aria-label="Weekly review">
      <h2>Weekly review</h2>
      {review ? <>
        {review.written ? <p>{review.written}</p> : review.lines.map((line,i)=><p key={i}>{line}</p>)}
        <Source source={review.source}/>
        <ReviewPlayback key={day} day={day} review={review}/>
      </> : <p>{failed?"Review unavailable.":"Preparing your review…"}</p>}
    </section>}
    {nudge && <aside className="panel nx-nudge" aria-label="Nexus suggestion" aria-live="polite">
      <button aria-label="Dismiss suggestion" onClick={()=>setNudge(undefined)}>×</button>
      <h2>Nexus</h2>
      <p>{nudge.text}</p>
      {nudge.command && <button onClick={()=>{setNudge(undefined);openNexus(nudge.command);}}>Review with Nexus</button>}
    </aside>}
  </>;
}
