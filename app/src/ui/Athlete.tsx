import { useEffect, useRef, useState } from "react";
import { liveQuery } from "dexie";
import { athleteGains } from "../../../shared/src/athlete";
import { SECTIONS } from "../../../shared/src/sport";
import { loadSport } from "../db/sport";
import { loadAthlete } from "../db/athlete";
import { db } from "../state";
import { Loading } from "./Shell";
import { Training, Stretches } from "./Training";
import { MatchLog, Recovery, Tactics } from "./Football";
import { Performance } from "./Performance";
import "./Athlete.css";

const tabs = ["stretches", ...SECTIONS] as const;
type Tab = typeof tabs[number];

export default function Athlete() {
  const [launch,consume]=useState(()=>new URLSearchParams(location.hash.split("?")[1]).get("start")??"");
  const [tab, setTab] = useState<Tab>(launch==="workout"?"workouts":"stretches");
  const last=useRef<number|undefined>(undefined);
  const [reward,notify]=useState<{xp:number}>();
  useEffect(()=>{
    if(launch) history.replaceState(null,"","#/athlete");
  },[launch]);
  useEffect(()=>{
    if(!reward) return;
    const timeout=setTimeout(()=>notify(undefined),3200);
    return ()=>clearTimeout(timeout);
  },[reward]);
  const [data, setData] = useState<Awaited<ReturnType<typeof read>>>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const sub = liveQuery(read).subscribe({ next: data=>{
      const total=athleteGains(data[0].events).reduce((sum,g)=>sum+g.xp,0);
      if(last.current!==undefined && total>last.current) notify({xp:total-last.current});
      last.current=total;
      setData(data);
    }, error: () => setError(true) });
    return () => sub.unsubscribe();
  }, []);
  if (error) return <p role="alert">Could not read training records. Reload to try again.</p>;
  if (!data) return <Loading />;
  const [log, sport] = data;
  return <div className="ath">
    {reward && <div className="ath-credit" role="status">+{reward.xp} XP</div>}
    <nav aria-label="Athlete sections">{tabs.map(t =>
      <button key={t} aria-pressed={tab === t} onClick={() => {consume("");setTab(t);}}>{t[0]!.toUpperCase() + t.slice(1)}</button>)}</nav>
    {tab === "stretches" ? <Stretches log={log} launch={launch} /> :
      <Performance key={tab} section={tab} sport={sport}>
        {tab === "workouts" && <Training log={log} launch={launch} matches={sport.matches} />}
        {tab === "football" && <>
          <div className="ath-grid"><MatchLog sport={sport} /><Recovery sport={sport} /></div>
          <Tactics sport={sport} />
        </>}
      </Performance>}
  </div>;
}
const read = () => Promise.all([loadAthlete(db), loadSport(db)]);
