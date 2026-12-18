import { useState } from "react";
import { dayKey } from "../../../shared/src/day";
import {
  seasonOf, matchSummary, SIDES, TOKEN_STYLE, MAX_TOKENS, FORMATIONS, addToken, moveToken, formation,
  type Match, type Recovery as Entry, type BoardBody, type Board,
} from "../../../shared/src/sport";
import { db, sync } from "../state";
import { logMatch, editMatch, addRecovery, editRecovery, saveBoard, deleteSport, type SportStore } from "../db/sport";
import { Day, Form, Num, Remove, dated, field, stamp, today, optional } from "./SportForm";

type Props = { sport: SportStore };

export function MatchLog({ sport }: Props) {
  const [m, edit] = useState<Match | null>();
  const [year, setYear] = useState(today);
  const season = seasonOf(year);
  const totals = matchSummary(sport.matches,season.from,season.to);
  const seasons = new Set([today(), ...sport.matches.map(x => dayKey(x.at))].map(d => seasonOf(d).from));
  return <section className="panel">
    <div className="panel-head"><h2>Match log</h2><button onClick={() => edit(null)}>Log match</button></div>
    <label>Season<select value={season.from} onChange={e => setYear(e.target.value)}>
      {[...seasons].sort().reverse().map(s => <option key={s} value={s}>{seasonOf(s).label}</option>)}
    </select></label>
    <div className="ath-totals">{Object.entries({ Played:totals.played, Minutes:totals.minutes, Goals:totals.goals, Assists:totals.assists }).map(([k,v]) =>
      <div key={k}><b>{v}</b>{k}</div>)}</div>
    <p>{totals.won} wins · {totals.drawn} draws · {totals.lost} losses · Rating {totals.averageRating ?? "—"} · G+A per 90 {totals.contributionsPer90 ?? "—"}</p>
    {[...sport.matches].reverse().filter(x => seasonOf(dayKey(x.at)).from === season.from).map(x =>
      <article className="ath-item" key={x.id}><strong>{x.opponent || "Match"} · {dated(x.at)}</strong>
        <b>{x.scoreFor === undefined ? "No score" : x.scoreFor + " – " + x.scoreAgainst} · {x.minutes} min</b>
        <div>{x.goals} goals · {x.assists} assists · {x.position} · Rating {x.rating ?? "—"}</div>{x.note}
        <div className="ath-row"><button onClick={() => edit(x)}>Edit match</button><Remove label="Delete match" action={() => deleteSport(db,x.id)} /></div>
      </article>)}
    {m !== undefined && <Form title={m ? "Edit match" : "Log match"} close={() => edit(undefined)} save={async d => {
      const body = { at:stamp(d,m?.at), opponent:field(d,"opponent"), minutes:Number(field(d,"minutes")),
        goals:Number(field(d,"goals")), assists:Number(field(d,"assists")), ...optional(d,"note"), ...optional(d,"position"),
        ...optional(d,"scoreFor",true), ...optional(d,"scoreAgainst",true), ...optional(d,"rating",true) };
      if (m) await editMatch(db,m.id,body); else await logMatch(db,body);
      setYear(dayKey(body.at));
    }}>
      <Day at={m?.at} />
      <label>Opponent<input name="opponent" maxLength={60} defaultValue={m?.opponent} required /></label>
      <div className="ath-fields">
        <Num name="scoreFor" label="Team score" max={30} value={m?.scoreFor} />
        <Num name="scoreAgainst" label="Opponent score" max={30} value={m?.scoreAgainst} />
        <Num name="minutes" label="Minutes" required max={130} value={m?.minutes} />
        <Num name="goals" label="Your goals" max={30} value={m?.goals ?? 0} />
        <Num name="assists" label="Assists" max={30} value={m?.assists ?? 0} />
        <Num name="rating" label="Rating / 10" min={1} max={10} value={m?.rating} />
      </div>
      <label>Position<input name="position" maxLength={20} defaultValue={m?.position} /></label>
      <label>Note<input name="note" maxLength={80} defaultValue={m?.note} /></label>
    </Form>}
  </section>;
}

export function Recovery({ sport }: Props) {
  const [r,edit] = useState<Entry | null>();
  return <section className="panel">
    <div className="panel-head"><h2>Recovery</h2><button onClick={() => edit(null)}>Add entry</button></div>
    {!sport.recovery.length && <p>No entries yet. Rate soreness and energy from 1 (low) to 5 (high).</p>}
    {sport.recovery.map(x => <article className="ath-item" key={x.id}>
      <strong>{x.on}</strong><b>Soreness {x.soreness ?? "—"} · Energy {x.energy ?? "—"}</b>{x.note}
      <div className="ath-row"><button onClick={() => edit(x)}>Edit entry</button>
        <Remove label="Delete entry" action={() => deleteSport(db,x.id)} /></div>
    </article>)}
    {r !== undefined && <Form title={r ? "Edit recovery" : "Add recovery"} close={() => edit(undefined)} save={d => {
      const body = { on:field(d,"day"), note:field(d,"note"), ...optional(d,"soreness",true), ...optional(d,"energy",true) };
      return r ? editRecovery(db,r.id,body) : addRecovery(db,body);
    }}>
      <Day on={r?.on} />
      <Num name="soreness" label="Soreness / 5" min={1} max={5} value={r?.soreness} />
      <Num name="energy" label="Energy / 5" min={1} max={5} value={r?.energy} />
      <label>Note<textarea name="note" maxLength={200} defaultValue={r?.note} /></label>
    </Form>}
  </section>;
}

const blank: BoardBody = { name:"", pitch:"half", tokens:[] };

// Preserve supplied shirts and fill gaps separately for each side, including legacy boards.
function shirts(tokens: BoardBody["tokens"]) {
  const used = new Set(tokens.filter(t => t.label?.trim()).map(t => t.side + ":" + t.label!.trim()));
  return tokens.map(t => {
    if (t.side === "ball") return "";
    if (t.label?.trim()) return t.label;
    let n = 1;
    while (used.has(t.side + ":" + n)) n++;
    used.add(t.side + ":" + n);
    return String(n);
  });
}

export function Tactics({ sport }: Props) {
  const [board,set] = useState(blank);
  const [id,identify] = useState<string>();
  const [index,select] = useState(-1);
  const [side,choose] = useState<"team"|"opponent">("team");
  const [status,report] = useState("");
  const [cleared, remember] = useState<BoardBody["tokens"]>();
  const numbers = shirts(board.tokens);
  const selected = board.tokens[index];
  const full = board.pitch === "full";
  function change(next: BoardBody) { remember(undefined); set(next); report("Unsaved changes"); }
  function open(b?: Board) {
    if (status === "Unsaved changes" && !confirm("Discard unsaved changes?")) return;
    remember(undefined); set(b ?? blank); identify(b?.id); select(-1); report("");
  }
  return <section className="panel">
    <div className="panel-head"><h2>Tactics board</h2><button onClick={() => open()}>New board</button></div>
    <div className="ath-grid">
      <div>
        <p>{full ? "Full pitch." : "Half pitch, goal at the top."} Drag players or use arrow keys. Hold Shift for larger steps.</p>
        <div className={"pitch " + (full ? "full-pitch" : "")}>
          <svg viewBox={full ? "0 0 100 150" : "0 0 100 100"} preserveAspectRatio="none" aria-hidden="true" stroke="#a8bed0" fill="none" strokeWidth=".48">
            <path d="M21 0V19H79V0M36 0V6H64V0M40 19Q50 30 60 19" />
            <circle cx="50" cy="12.5" r=".86" fill="#a8bed0" stroke="none" />
            <circle cx="50" cy={full ? 75 : 100} r="15.5" />
            {full && <><path d="M0 75H100M21 150V131H79V150M36 150V144H64V150M40 131Q50 120 60 131" /><circle cx="50" cy="137.5" r=".86" fill="#a8bed0" stroke="none" /></>}
          </svg>
          {board.tokens.map((t,i) => {
            const style = TOKEN_STYLE[t.side];
            return <button className="token" aria-label={(style.name+" "+numbers[i]).trim()} aria-pressed={index===i} key={i}
              style={{ left:t.x*100+"%", top:t.y*100+"%", background:style.colour, borderRadius:"50%" }}
              onFocus={() => select(i)}
              onPointerDown={e => { select(i); e.currentTarget.focus({preventScroll:true}); e.currentTarget.setPointerCapture(e.pointerId); }}
              onPointerMove={e => {
                if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                const rect = e.currentTarget.parentElement!.getBoundingClientRect();
                change(moveToken(board,i,(e.clientX-rect.left)/rect.width-t.x,(e.clientY-rect.top)/rect.height-t.y));
              }}
              onKeyDown={e => {
                const step = e.shiftKey ? .05 : .01;
                const dx = e.key==="ArrowLeft" ? -step : e.key==="ArrowRight" ? step : 0;
                const dy = e.key==="ArrowUp" ? -step : e.key==="ArrowDown" ? step : 0;
                if (dx || dy) { e.preventDefault(); change(moveToken(board,i,dx,dy)); }
              }}>{numbers[i]}</button>;
          })}
        </div>

      </div>
      <div>
        <div className="ath-row">{(["half","full"] as const).map(p => <button key={p} aria-pressed={board.pitch===p} onClick={() => change({...board,pitch:p})}>{p==="full" ? "Full pitch" : "Half pitch"}</button>)}</div>
        <div className="ath-row">{SIDES.map(s => <button key={s} disabled={board.tokens.length>=MAX_TOKENS} onClick={() => {
          select(board.tokens.length); const next = addToken(board,s);
          const label = shirts(next.tokens).at(-1);
          change(label ? addToken(board,s,label) : next);
        }}>Add {TOKEN_STYLE[s].name.toLowerCase()}</button>)}</div>
        <div className="ath-row">
          <button disabled={!board.tokens.length} onClick={() => {
            change({...board,tokens:[]});
            remember(board.tokens);
            select(-1);
          }}>Clear board</button>
          {cleared && <button onClick={() => change({...board,tokens:cleared})}>Undo clear</button>}
        </div>
        {selected && <div className="ath-row">
          {selected.side !== "ball" && <label>Shirt number<input maxLength={3} placeholder={numbers[index]} value={selected.label ?? ""} onChange={e =>
            change({...board,tokens:board.tokens.map((x,i) => i===index ? {...x,label:e.target.value} : x)})} /></label>}
          <button onClick={() => { change({...board,tokens:board.tokens.filter((_,i) => i!==index)}); select(-1); }}>Remove token</button>
        </div>}
        {full && <>
          <label>Replace formation for<select value={side} onChange={e => choose(e.target.value as typeof side)}><option value="team">Teammates</option><option value="opponent">Opponents</option></select></label>
          <div className="ath-row">{FORMATIONS.map(shape => <button key={shape} disabled={board.tokens.filter(t => t.side !== side).length+11>MAX_TOKENS}
            onClick={() => { change({...board,tokens:[...board.tokens.filter(t => t.side!==side),...formation(shape,side)]}); select(-1); }}>{shape}</button>)}</div>
        </>}
        <label>Board name<input maxLength={40} value={board.name} onChange={e => change({...board,name:e.target.value})} /></label>
        <div className="ath-row">
          <button className="primary" disabled={!board.name.trim() || status==="Saving…"} onClick={async () => {
            report("Saving…");
            try { identify(await saveBoard(db,board,id)); sync.soon(); report("Saved"); }
            catch { report("Could not save. Please retry."); }
          }}>Save board</button><span role="status">{status}</span>
        </div>
        {sport.boards.map(b => <div className="ath-row ath-item" key={b.id}>
          <button onClick={() => open(b)}>{b.name}</button>
          <Remove label="Delete board" action={async () => {
            await deleteSport(db,b.id);
            if (id===b.id) { remember(undefined); set(blank); identify(undefined); select(-1); report(""); }
          }} />
        </div>)}
      </div>
    </div>
  </section>;
}
