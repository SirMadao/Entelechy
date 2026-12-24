import { useState, type ReactNode } from "react";
import {
  radar, STATS, testSummary, formatValue, personalBests, UNITS,
  type Section, type SportTest, type SportResult, type TestBody, type StatId, type Unit,
} from "../../../shared/src/sport";
import { db, useNow } from "../state";
import { addTest, editTest, deleteSport, editResult, logResult, type SportStore } from "../db/sport";
import { RadarScope } from "./RadarScope";
import { Form, Remove, Day, Num, field, optional, stamp, dated } from "./SportForm";

function value(test: SportTest, result: SportResult | null) {
  return result ? formatValue(result.value, test.unit) + (test.unit === "s" && result.value < 60 ? " s" : "") : "—";
}

function Chart({ sport, section }: { sport: SportStore; section: Section }) {
  useNow(60000);
  const now = Date.now();
  const at = (date: number) => radar(section, sport.tests, sport.allResults, date);
  const [selected,select]=useState<StatId>();
  const current = at(now), old = at(now - 90 * 86400000);
  const axis=current.axes.find(a=>a.stat===selected);
  return <section className="panel ath-radar">
    <div><h2>{section} · Last 90 days</h2>
      <RadarScope axes={current.axes.map(a=>({key:a.stat,label:a.label,score:a.score,text:a.score===null?"—":String(Math.round(a.score))}))}
        past={old.axes.map(a=>a.score)} selected={selected} onSelect={k=>select(k===selected?undefined:k)} />
      <div className="ath-key"><span>● Current</span><span>◌ 90 days ago</span></div>
    </div>
    <div aria-live="polite">{axis ? <><h2>{axis.label} · Score</h2>
      <strong className="ath-number">{axis.score??"—"}</strong> / 100
      <p>Best results in the last 90 days</p>
      {axis.from.map(x=><div key={x.test.id} className="ath-item">{x.test.name}<b>{value(x.test,x.result)} · {x.score}/100</b></div>)}
      {!axis.from.length && <p>No recent results for this axis.</p>}
      <button className="back" onClick={()=>select(undefined)}>All scores</button>
    </> : <><h2>Overall score</h2>
      <strong className="ath-number">{current.overall ?? "—"}</strong> / 100
      <p>{current.filled} of 5 axes measured · Only recent results count.</p>
      <dl className="ath-breakdown">
        {current.axes.map(axis => <div key={axis.stat}>
          <dt>{axis.label}</dt><dd>{axis.score ?? "—"}</dd>
          {axis.from.map(x => <dd key={x.test.id}>{x.test.name} · {value(x.test,x.result)} · {Math.round(x.score)}/100</dd>)}
        </div>)}
      </dl></>}
    </div>
  </section>;
}

function readValue(raw: string, unit: Unit) {
  const parts = /^(\d+):([0-5]\d(?:\.\d+)?)$/.exec(raw);
  const n = parts && unit === "s" ? Number(parts[1])*60 + Number(parts[2]) : Number(raw);
  if (!raw || !Number.isFinite(n) || n < 0 || n > 100000) throw Error("Enter a positive value or zero. For times use seconds or m:ss.");
  return n;
}

type Editor = { kind:"test"; test?: SportTest } | { kind:"result"; test:SportTest; result?:SportResult };

export function Performance({ section, sport, children }: { section: Section; sport: SportStore; children: ReactNode }) {
  const [editor, edit] = useState<Editor | null>(null);
  const close = () => edit(null);
  const tests = sport.tests.filter(t => t.section === section);
  const records = personalBests(sport.tests, sport.allResults, section);
  const t = editor?.test;
  const r = editor?.kind === "result" ? editor.result : undefined;
  return <>
    <Chart sport={sport} section={section} />
    {children}
    <div className="ath-grid ath-tests">
      <section className="panel"><div className="panel-head"><h2>Tests</h2><button onClick={() => edit({ kind:"test" })}>Add a test</button></div>
        {!tests.length && <p>Add a test to start your radar.</p>}
        {tests.map(test => {
          const summary = testSummary(test, sport.allResults);
          return <article key={test.id} className="ath-item">
            <div className="ath-row"><strong>{test.name}</strong>
              <button onClick={() => edit({ kind:"result", test })}>Log result</button></div>
            <div>Latest <b>{value(test,summary.latest)}</b> · Best <b>{value(test,summary.best)}</b> {summary.latestIsBest && <em key={summary.latest?.id} className="new-record">New PB</em>}</div>
            <details><summary>Results & settings · {summary.results.length}</summary>
              <div className="ath-row"><button onClick={() => edit({ kind:"test", test })}>Edit test</button>
                <Remove label="Hide test" action={() => deleteSport(db,test.id)} /></div>
              {[...summary.results].reverse().map(result => <div key={result.id} className="ath-row">
                <span>{dated(result.at)} · {value(test,result)} {result.note}</span>
                {result.workoutId ? <button onClick={() => {
                  const el = document.getElementById("workout-" + result.workoutId);
                  el?.closest("details")?.setAttribute("open", ""); // an older one is folded away
                  el?.focus(); el?.scrollIntoView({ block:"center" });
                }}>View workout</button> : <>
                  <button onClick={() => edit({ kind:"result", test, result })}>Edit result</button>
                  <Remove label="Delete result" action={() => deleteSport(db,result.id)} />
                </>}
              </div>)}
            </details>
          </article>;
        })}
      </section>
      <section className="panel"><h2>Personal records</h2>
        {!records.length && <p>Beat a previous best to see it here. {tests[0] && <button onClick={()=>edit({kind:"result",test:tests[0]!})}>Log {tests[0].name}</button>}</p>}
        {records.map(result => {
          const test = tests.find(x => x.id === result.testId)!;
          return <div key={result.id} className="ath-item"><strong>{test.name}</strong><b>{value(test,result)}</b><small>{dated(result.at)}</small></div>;
        })}
      </section>
    </div>
    {editor?.kind === "test" && <Form title={t ? "Edit test" : "Add a test"} close={close} save={async d => {
      const unit = field(d,"unit") as Unit;
      const body: TestBody = { section, name:field(d,"name"), stat:field(d,"stat") as StatId, unit,
        better:field(d,"better") as TestBody["better"], floor:readValue(field(d,"floor"),unit),
        target:readValue(field(d,"target"),unit), ...optional(d,"exercise") };
      if (body.better === "higher" ? body.target <= body.floor : body.target >= body.floor) throw Error("Target must beat the floor.");
      return t ? editTest(db,t.id,body) : addTest(db,body);
    }}>
      <label>Test name<input required name="name" maxLength={40} defaultValue={t?.name} /></label>
      <label>Axis<select name="stat" defaultValue={t?.stat}>{STATS[section].map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
      <label>Unit<select name="unit" defaultValue={t?.unit ?? "count"}>{UNITS.map(u => <option key={u}>{u}</option>)}</select></label>
      <label>Better result<select name="better" defaultValue={t?.better ?? "higher"}><option value="higher">Higher</option><option value="lower">Lower</option></select></label>
      <label>Floor · 0 points<input required name="floor" defaultValue={t?.floor ?? 0} /></label>
      <label>Target · 100 points<input required name="target" defaultValue={t?.target} /></label>
      {section === "workouts" && <label>Exercise to track (optional)<input name="exercise" defaultValue={t?.exercise} maxLength={60} /></label>}
    </Form>}
    {editor?.kind === "result" && t && <Form title={(r ? "Edit result · " : "Log result · ") + t.name} close={close} save={d => {
      const body = { testId:t.id, at:stamp(d,r?.at), value:readValue(field(d,"value"),t.unit), ...optional(d,"note") };
      return r ? editResult(db,r.id,body) : logResult(db,body);
    }}>
      <Day at={r?.at} />
      <label>Result ({t.unit === "s" ? "seconds or m:ss" : t.unit})<input required name="value" defaultValue={r?.value} /></label>
      <label>Note<input name="note" maxLength={80} defaultValue={r?.note} /></label>
    </Form>}
  </>;
}
