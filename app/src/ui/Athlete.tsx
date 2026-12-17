import { useEffect, useState } from "react";
import { liveQuery } from "dexie";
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
  const [tab, setTab] = useState<Tab>("stretches");
  const [data, setData] = useState<Awaited<ReturnType<typeof read>>>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const sub = liveQuery(read).subscribe({ next: setData, error: () => setError(true) });
    return () => sub.unsubscribe();
  }, []);
  if (error) return <p role="alert">Could not read training records. Reload to try again.</p>;
  if (!data) return <Loading />;
  const [log, sport] = data;
  return <div className="ath">
    <nav aria-label="Athlete sections">{tabs.map(t =>
      <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t[0]!.toUpperCase() + t.slice(1)}</button>)}</nav>
    {tab === "stretches" ? <Stretches log={log} /> :
      <Performance key={tab} section={tab} sport={sport}>
        {tab === "workouts" && <Training log={log} />}
        {tab === "football" && <>
          <div className="ath-grid"><MatchLog sport={sport} /><Recovery sport={sport} /></div>
          <Tactics sport={sport} />
        </>}
      </Performance>}
  </div>;
}
const read = () => Promise.all([loadAthlete(db), loadSport(db)]);
