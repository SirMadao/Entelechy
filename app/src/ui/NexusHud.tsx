import { motion } from "./motionBudget";
import { memo, useEffect, useState } from "react";
import { db } from "../state";
import { googleStatus, listEvents } from "../google";
import { timeOfDay } from "./format";
import { loadSessions } from "../db/timer";
import { loadActivities, loadBlocks } from "../db/chronos";
import { loadTodos } from "../db/todos";
import { loadAcademy } from "../db/academy";
import { loadAthlete } from "../db/athlete";
import { loadProgressionChoices } from "../db/progression";
import { progression } from "../../../shared/src/progression";
import { dayKey } from "../../../shared/src/day";
import { blocksOnDay, blockTitle, londonInstant, addDays } from "../../../shared/src/chronos";
import { SUBJECTS, subject } from "../../../shared/src/academy/subjects";
import { rankingInputs } from "../../../shared/src/academy/papers";
import { rank } from "../../../shared/src/academy/ranking";
import { lastRevised, reviseNext } from "../../../shared/src/academy/revision";

async function snapshot(){
  const now=Date.now(), today=dayKey(now);
  const [{sessions},activities,blocks,academy,athlete,choices,todos]=await Promise.all([
    loadSessions(db),loadActivities(db),loadBlocks(db),loadAcademy(db),loadAthlete(db),loadProgressionChoices(db),loadTodos(db)
  ]);
  const {papers,attempts,exams,ticks}=academy;
  const prog=progression({sessions:sessions.filter(s=>!s.discarded && s.state==="finished"),
    papers,attempts,exams,athlete:athlete.events,todos,blocks,...choices,now});
  const quest=prog.quests.find(q=>q.state==="active");
  const exam=exams.filter(e=>e.day && e.day>=today).sort((a,b)=>a.day!.localeCompare(b.day!))[0];
  const spec=(exam && subject(exam.subject)) || SUBJECTS[0]!;
  const inputs=rankingInputs(spec.id,papers,attempts);
  const next=reviseNext(spec,rank(spec,inputs.papers,inputs.attempts,today),lastRevised(ticks,spec.id),today)[0];
  const plan=blocksOnDay(blocks,today).map(b=>({start:b.start,end:b.end,title:blockTitle(b,activities.all)}));
  const ids=new Set(blocks.filter(b=>!b.deleted).map(b=>b.id));
  const schedule=()=> {
    const item=plan.filter(p=>p.end>now).sort((a,b)=>a.start-b.start)[0];
    return [item?.title ?? "Nothing coming up",item?timeOfDay(item.start)+" – "+timeOfDay(item.end):"Chronos"];
  };
  const panels=[
    ["Level "+prog.level.level,prog.level.into+" / "+prog.level.cost+" XP"],
    schedule(),
    [quest?.name ?? "No active quest","Odyssey"],
    [next?.title ?? "No topic due",spec.name+(next?" · "+next.code:"")]
  ];
  async function calendar(){
    if(!(await googleStatus()).connected)return;
    const events=await listEvents(londonInstant(today,0),londonInstant(addDays(today,1),0));
    for(const e of events)if(!e.allDay && !(e.blockId && ids.has(e.blockId)))plan.push(e);
    return schedule();
  }
  return {panels,calendar};
}


export const NexusHud=memo(function NexusHud(){
  const [cards,setCards]=useState<string[][]>();
  useEffect(()=>{
    let live=true;
    // Keep the first paint free for the nameplate and the orb.
    const timer=window.setTimeout(()=>{
      void snapshot().then(({panels,calendar})=>{
        if(!live)return;
        setCards(panels);
        void calendar().then(plan=>{
          if(live && plan)setCards(panels.map((p,i)=>i===1?plan:p));
        }).catch(()=>{ /* Local plan remains available offline. */ });
      }).catch(()=>{if(live)setCards([]);});
    },motion.quick);
    return ()=>{live=false;clearTimeout(timer);};
  },[]);
  return <div className="nx-hud">
    {["Progress","Today’s plan","Next quest","Revise next"].map((label,i)=>
      <div className="nx-card" key={label}>
        <small>{label}</small>
        <strong>{cards?.[i]?.[0] ?? (cards?"Unavailable":"…")}</strong>
        <span>{cards?.[i]?.[1]}</span>
      </div>)}
  </div>;
});
