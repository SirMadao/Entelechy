/** Chess: rating by week in one pool, the mistakes that keep coming back, and puzzles. */
import { useState } from "react";
import { mondayOf } from "../../../shared/src/chronos";
import {
  CONTROLS, GAME_RESULTS, levelOf, MAX_PUZZLES, MAX_RATING, mistakeCounts, MISTAKES, nextDrill, PLATFORMS, poolOf, ratingWeeks, skillTrack, type GameBody, type PuzzlesBody, type Saved,
} from "../../../shared/src/skills";
import { deleteSkill, saveSkill } from "../db/skills";
import { db } from "../state";
import { Aside, FirstTime, FormDialog, Hero, monthDay, Panel, plural, ScoreLine, SkillBar, StartButton, type Sk } from "./SkillsParts";

const RESULTS = { win: "Win", draw: "Draw", loss: "Loss" };
type Editing = { kind: "game"; game: Saved<GameBody> | null; ratingOnly?: boolean } | { kind: "puzzles"; log: Saved<PuzzlesBody> | null } | { kind: "goal" };

export function ChessPage({ sk }: { sk: Sk; q: URLSearchParams }) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const pools = [...new Set(sk.games.filter((g) => g.rating !== null).map(poolOf))];
  const lastRated = [...sk.games].reverse().find((g) => g.rating !== null);
  const pool = picked && pools.includes(picked) ? picked : lastRated ? poolOf(lastRated) : null;
  const points = pool ? ratingWeeks(sk.games, pool) : [];
  const now = points.at(-1), first = points[0];
  const control = pool?.split(" · ")[1]?.toLowerCase();
  const change = now && first ? now.rating - first.rating : 0;
  const mistakes = mistakeCounts(sk.games), reviewed = mistakes.reduce((n, m) => n + m.games, 0);
  const drill = nextDrill(sk.games);
  const week = sk.puzzles.filter((p) => mondayOf(p.on) === mondayOf(sk.today));
  const solved = week.reduce((n, p) => n + p.solved, 0), tried = week.reduce((n, p) => n + p.tried, 0);
  const ratings = points.map((p) => p.rating);
  const track = skillTrack(sk.tracks, "chess");
  const nothing = !sk.games.length && !sk.puzzles.length;
  const goal = sk.goal ? now && now.rating >= sk.goal ? `You have reached your goal of ${sk.goal}.` : `Your goal is ${sk.goal}.` : "";
  const log = [...sk.games.map((g) => ({ on: g.on, at: g.at, id: g.id, title: g.result ? RESULTS[g.result] : "Rating", text: [poolOf(g), g.mistake].filter(Boolean).join(" · "), right: g.rating, edit: () => setEditing({ kind: "game", game: g }) })),
    ...sk.puzzles.map((p) => ({ on: p.on, at: p.at, id: p.id, title: "Puzzles", text: `${p.solved} of ${p.tried} solved`, right: null, edit: () => setEditing({ kind: "puzzles", log: p }) }))]
    .sort((a, b) => b.on.localeCompare(a.on) || b.at - a.at);
  return <>
    <SkillBar skill="chess" name="Chess" />
    {now ? <Hero skill="chess" cap={pool!} title={`${now.rating} ${control} rating`}
      acts={<><StartButton sk={sk} skill="chess" /><button onClick={() => setEditing({ kind: "game", game: null })}>Log game result</button><button onClick={() => setEditing({ kind: "goal" })}>{sk.goal ? "Change goal" : "Set a goal"}</button></>}>
      {[points.length > 1 ? `${change === 0 ? "Level" : `${change > 0 ? "Up" : "Down"} ${plural(Math.abs(change), "point")}`} since ${monthDay(first!.on)}.` : "Log a rating each week to see where it is going.", goal].filter(Boolean).join(" ")}</Hero>
      : <Hero skill="chess" cap={track ? `Level ${String(levelOf(track, sk.today).level).padStart(2, "0")}` : "First session"} title="Start from your own rating."
        acts={<><button className="primary" onClick={() => setEditing({ kind: "game", game: null, ratingOnly: true })}>Log first rating</button><button onClick={() => sk.start("chess")}>{`Start ${sk.minutesFor("chess")} min practice`}</button>{!nothing && <button onClick={() => setEditing({ kind: "game", game: null })}>Log game result</button>}</>}>
        Choose your platform and time control so every comparison uses the same ratings.</Hero>}
    {nothing ? <FirstTime sk={sk} skill="chess" kit="Phone or PC" track={[["Your rating", "One point a week, so you see the direction and not every wobble."], ["Recurring mistakes", "Tag one mistake after a game. Patterns appear once one repeats."]]} />
      : <div className="sk-pair">
        <Panel title={control ? `${control} rating` : "Rating"} side={pools.length > 1 ? <label className="sk-inline">Ratings for<select value={pool!} onChange={(e) => setPicked(e.target.value)}>{pools.map((p) => <option key={p}>{p}</option>)}</select></label> : plural(points.length, "week")}>
          {points.length > 1 ? <ScoreLine label="Last rating of each week" low={Math.min(...ratings)} high={Math.max(...ratings)} points={points.map((p) => ({ key: p.on, x: monthDay(p.on), y: p.rating }))} />
            : <><h3>{points.length ? `${now!.rating} on ${monthDay(now!.on)}` : "No rating yet."}</h3><p className="muted">A line appears once you have ratings from two different weeks.</p></>}
          {points.length > 1 && <p className="muted">The last rating you logged each week, all {pool}.</p>}
        </Panel>
        <Panel title="Recurring mistakes" side={plural(reviewed, "reviewed game")}>
          <h3>{!mistakes.length ? "Tag one mistake after each game." : mistakes[0]!.games > 1 ? `${mistakes[0]!.mistake} ${mistakes[1]?.games === mistakes[0]!.games ? "and " + mistakes[1].mistake.toLowerCase() + " come up most often" : `${/s$/.test(mistakes[0]!.mistake) ? "come" : "comes"} up most often`}.` : "Nothing has repeated yet."}</h3>
          <ul className="sk-counts">{mistakes.slice(0, 4).map((m) => <li key={m.mistake}><strong>{m.mistake}</strong><b>{plural(m.games, "game")}</b><div aria-hidden="true"><i style={{ width: `${(100 * m.games) / reviewed}%` }} /></div></li>)}</ul>
          <p className="muted">One main mistake for each reviewed game.</p>
        </Panel></div>}
    {!nothing && <Panel title="Puzzles this week" side={<button onClick={() => setEditing({ kind: "puzzles", log: null })}>Log puzzle results</button>}>
      <h3>{tried ? `${solved} of ${tried} solved` : "None logged yet this week"}</h3>
      {drill && <Aside title="Next drill"><p><a href={drill.url} target="_blank" rel="noreferrer">{drill.drill} ↗</a> to work on “{drill.name.toLowerCase()}”.</p></Aside>}</Panel>}
    {log.length > 0 && <Panel title="Your log" side={plural(log.length, "entry", "entries")}><ul className="sk-list">{log.slice(0, all ? undefined : 5).map((e) =>
      <li key={e.id}><div><strong>{e.title}</strong><small>{monthDay(e.on)} · {e.text}</small></div>{e.right && <b className="sk-score">{e.right}</b>}<button aria-label={`Edit ${e.title} from ${monthDay(e.on)}`} onClick={e.edit}>Edit</button></li>)}</ul>
      {log.length > 5 && <div className="acts"><button onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${log.length}`}</button></div>}</Panel>}
    {editing?.kind === "game" && <GameDialog sk={sk} game={editing.game} ratingOnly={!!editing.ratingOnly} onClose={() => setEditing(null)} />}
    {editing?.kind === "puzzles" && <PuzzlesDialog sk={sk} log={editing.log} onClose={() => setEditing(null)} />}
    {editing?.kind === "goal" && <GoalDialog sk={sk} onClose={() => setEditing(null)} />}
  </>;
}

const number = (text: string, min: number, max: number) => { const n = Number(text); return text.trim() && Number.isInteger(n) && n >= min && n <= max ? n : null; };

function GameDialog({ sk, game, ratingOnly, onClose }: { sk: Sk; game: Saved<GameBody> | null; ratingOnly: boolean; onClose: () => void }) {
  const last = game ?? sk.games.at(-1);
  const [on, setOn] = useState(game?.on ?? sk.today);
  const [platform, setPlatform] = useState<GameBody["platform"]>(last?.platform ?? "Chess.com");
  const [control, setControl] = useState<GameBody["control"]>(last?.control ?? "Rapid");
  const [result, setResult] = useState<GameBody["result"]>(game?.result ?? null);
  const [rating, setRating] = useState(String(game?.rating ?? ""));
  const [mistake, setMistake] = useState(game?.mistake ?? "");
  const n = number(rating, 1, MAX_RATING);
  const badRating = !!rating.trim() && n === null;
  return <FormDialog title={game ? "Edit entry" : ratingOnly ? "Log your rating" : "Log game result"} ready={!!on && on <= sk.today && !badRating && (ratingOnly ? n !== null : n !== null || result !== null)} onClose={onClose}
    save={() => sk.run(() => saveSkill(db, "game.set", { on, platform, control, rating: n, result, mistake }, game?.id))}
    remove={game ? { text: "Delete entry", ask: "Delete this entry?", go: () => sk.run(() => deleteSkill(db, game.id)) } : undefined}>
    <div className="sk-fields"><label>Where you play<select value={platform} onChange={(e) => setPlatform(e.target.value as typeof platform)}>{PLATFORMS.map((p) => <option key={p}>{p}</option>)}</select></label>
      <label>Time control<select value={control} onChange={(e) => setControl(e.target.value as typeof control)}>{CONTROLS.map((p) => <option key={p}>{p}</option>)}</select></label></div>
    {!ratingOnly && <div className="sk-choice three" role="group" aria-label="Result">{GAME_RESULTS.map((r) => <button type="button" key={r} aria-pressed={result === r} onClick={() => setResult(result === r ? null : r)}><strong>{RESULTS[r]}</strong></button>)}</div>}
    <div className="sk-fields"><label>{ratingOnly ? "Your rating now" : "Rating after the game (optional)"}<input inputMode="numeric" value={rating} onChange={(e) => setRating(e.target.value)} /></label>
      <label>Date<input type="date" max={sk.today} value={on} onChange={(e) => setOn(e.target.value)} /></label></div>
    {badRating && <p className="error">Give a rating from 1 to {MAX_RATING}.</p>}
    {!ratingOnly && <label>Your main mistake, if you reviewed it<select value={mistake} onChange={(e) => setMistake(e.target.value)}><option value="">Not reviewed, or no clear mistake</option>{MISTAKES.map((m) => <option key={m.name}>{m.name}</option>)}</select></label>}
  </FormDialog>;
}

function PuzzlesDialog({ sk, log, onClose }: { sk: Sk; log: Saved<PuzzlesBody> | null; onClose: () => void }) {
  const [on, setOn] = useState(log?.on ?? sk.today);
  const [solved, setSolved] = useState(String(log?.solved ?? ""));
  const [tried, setTried] = useState(String(log?.tried ?? ""));
  const t = number(tried, 1, MAX_PUZZLES), s = t === null ? null : number(solved, 0, t);
  return <FormDialog title={log ? "Edit puzzles" : "Log puzzle results"} ready={!!on && on <= sk.today && s !== null} onClose={onClose}
    save={() => sk.run(() => saveSkill(db, "puzzles.set", { on, solved: s!, tried: t! }, log?.id))}
    remove={log ? { text: "Delete entry", ask: "Delete this entry?", go: () => sk.run(() => deleteSkill(db, log.id)) } : undefined}>
    <div className="sk-fields"><label>How many you tried<input autoFocus inputMode="numeric" value={tried} onChange={(e) => setTried(e.target.value)} /></label><label>How many you solved<input inputMode="numeric" value={solved} onChange={(e) => setSolved(e.target.value)} /></label>
      <label>Date<input type="date" max={sk.today} value={on} onChange={(e) => setOn(e.target.value)} /></label></div>
    {t !== null && solved.trim() && s === null && <p className="error">Solved can’t be more than tried.</p>}
  </FormDialog>;
}

function GoalDialog({ sk, onClose }: { sk: Sk; onClose: () => void }) {
  const [rating, setRating] = useState(String(sk.goal ?? ""));
  const n = number(rating, 1, MAX_RATING);
  return <FormDialog title="Rating goal" ready={n !== null || !rating.trim()} onClose={onClose} save={() => sk.run(() => saveSkill(db, "chess.goal", { rating: n }))}>
    <label>The rating you are aiming for<input autoFocus inputMode="numeric" value={rating} onChange={(e) => setRating(e.target.value)} /></label><p className="muted">Leave it empty for no goal.</p>
  </FormDialog>;
}
