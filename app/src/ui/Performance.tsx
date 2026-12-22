import { useState, type ReactNode } from "react";
import {
  radar, STATS, testSummary, formatValue, personalBests, UNITS,
  type Section, type SportTest, type SportResult, type TestBody, type Radar, type StatId, type Unit,
} from "../../../shared/src/sport";
import { db, useNow } from "../state";
import { addTest, editTest, deleteSport, editResult, logResult, type SportStore } from "../db/sport";
import { Form, Remove, Day, Num, field, optional, stamp, dated } from "./SportForm";

function point(i: number, radius: number) {
  const angle = 2 * Math.PI * i / 5;
  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) };
}
function Trace({ chart, past }: { chart: Radar; past: boolean }) {
  const points = chart.axes.map((a,i) => a.score === null ? null : point(i, a.score * 1.25));
  return <g className={past?"":"ath-current"} stroke={past ? "var(--violet)" : "var(--accent)"} opacity={past ? .55 : 1}
    strokeWidth="2.5" strokeDasharray={past ? "5 4" : undefined}>
    {points.map((p,i) => {
      if (!p) return null;
      const next = points[(i+1)%5];
      return <g key={i}>
        {next && <path d={`M0 0L${p.x} ${p.y}L${next.x} ${next.y}Z`} fill={past ? "#af9bff14" : "#51deff40"} stroke="none" />}
        {next && <line x1={p.x} y1={p.y} x2={next.x} y2={next.y} />}
        <circle cx={p.x} cy={p.y} r={past ? 6 : 4} fill="var(--bg)" />
      </g>;
    })}
  </g>;
}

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
      <div className="ath-scope">
        <svg viewBox="-200 -176 400 352" aria-hidden="true" fill="none" stroke="#32748e">
          <defs>
            <radialGradient id="scope-depth">
              <stop stopColor="#225487" stopOpacity=".65"/>
              <stop offset=".83" stopColor="#0a223b" stopOpacity=".4"/>
              <stop offset="1" stopColor="#27dcff" stopOpacity=".13"/>
            </radialGradient>
          </defs>
          <circle r="138" fill="url(#scope-depth)" stroke="#30607c"/>
          <circle r="160" strokeOpacity=".5"/>
          {[0,90,180,270].map(angle=><g key={angle} transform={"rotate("+angle+")"}>
            <path d="M-4 -163H4L0 -155Z" fill="#87f2ff" stroke="none"/>
            <path d="M-25 -131H-8M8 -131H25" stroke="#4db9dd"/>
          </g>)}
          <circle r="144" strokeOpacity=".5" />
          {[25,50,75,100,125].map(r => <polygon key={r} strokeDasharray="2 3" points={current.axes.map((_,i) => {
            const p = point(i,r); return p.x + "," + p.y;
          }).join(" ")} />)}
          {current.axes.map((a,i) => { const p = point(i,125);
            return <line key={a.stat} x2={p.x} y2={p.y} strokeDasharray="2 3" stroke={a.stat===selected?"var(--accent)":"#486588"} />;
          })}
          <circle r="3" fill="#acfbff" stroke="none"/>
          <Trace chart={old} past /><Trace chart={current} past={false} />
        </svg>
        <div className="ath-rotations" aria-hidden="true">
        <svg className="ath-layer ath-scan" viewBox="-176 -176 352 352" aria-hidden="true" fill="none" stroke="#32748e">
          <g stroke="var(--accent)">
            {Array.from({length:20},(_,i)=><path key={i} transform={"rotate("+(-2*i)+")"} d="M0 0L-4.4 -124H0Z" fill="currentColor" fillOpacity={.21*(1-i/20)} stroke="none"/>)}
            <path d="M0 0V-138" opacity=".8"/>
            <path d="M-32 -140A144 144 0 0 1 0 -144" strokeWidth="2"/>
            <circle cy="-144" r="2.5" fill="currentColor"/>
          </g>
        </svg>
        <svg className="ath-layer ath-ticks" viewBox="-176 -176 352 352" aria-hidden="true" fill="none" stroke="#32748e">
          <circle r="156" strokeDasharray="1 6" strokeWidth="6" stroke="#4696ae" />
        </svg>
        <svg className="ath-layer ath-rim" viewBox="-176 -176 352 352" aria-hidden="true" fill="none" stroke="#32748e">
          <circle r="165" pathLength="360" strokeDasharray="18 2 3 2 3 62" strokeWidth="3" stroke="#49daff"/>
        </svg>
        <svg className="ath-layer ath-orbit" viewBox="-176 -176 352 352" aria-hidden="true" fill="none" stroke="#32748e">
          <circle r="149" pathLength="100" strokeDasharray="6 1 1 2" strokeWidth="2" />
        </svg>
        </div>
        {current.axes.map((a,i) => {
          const p = point(i,149);
          return <button type="button" className="ath-axis" key={a.stat} aria-pressed={a.stat===selected} onClick={()=>select(a.stat===selected?undefined:a.stat)}
            style={{ left: (50+p.x/4)+"%", top: (50+p.y/3.52)+"%" }}>
            {a.label}<b>{a.score === null ? "—" : Math.round(a.score)}</b></button>;
        })}
      </div>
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
