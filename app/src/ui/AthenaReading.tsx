/** Reading time: the shared focus timer (Sanctuary's), running for a book or article, and past sessions. */
import { useState } from "react";
import { chapterLabel, READING_ACTIVITY, type Source } from "../../../shared/src/athena";
import { focusMs } from "../../../shared/src/timer";
import { markReached } from "../db/athena";
import { finishSession, pauseSession, resumeSession, type SessionView } from "../db/timer";
import { write } from "../db/write";
import { db, useNow } from "../state";
import { dayName, hrefs, placeText, type Ath } from "./Athena";
import { Cover } from "./AthenaArt";
import { SourceSelect } from "./AthenaAdd";
import { duration } from "./format";
import { Icon } from "./Icon";
import { useNamePage } from "./pageTitle";
import { InstrumentLayer } from "./ReactorSweep";

const pad = (n: number) => String(n).padStart(2, "0");
const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`; };

export function ReadingPage({ ath }: { ath: Ath }) {
  useNamePage("Reading time");
  const [reached, setReached] = useState<{ session: string; source: Source; ms: number } | null>(null);
  const [shown, setShown] = useState(20);
  const about = ath.open ? ath.reading.get(ath.open.id) : undefined;
  const reading = ath.open && (about || ath.open.activityId === READING_ACTIVITY);
  const recent = ath.sources.filter((s) => !s.deleted && !s.done).slice(0, 3);
  return <>
    {reached ? <Reached key={reached.session} {...reached} ath={ath} onDone={() => setReached(null)} />
      : reading ? <Now ath={ath} session={ath.open!} source={ath.sources.find((s) => s.id === about?.source) ?? null} onFinish={setReached} />
      : <section className="panel start"><h2>{ath.open ? "Timer in use" : "Ready to read"}</h2>
        {ath.open ? <><p>Another session is running. Finish it in Sanctuary first.</p><a className="button" href="#/sanctuary">Open Sanctuary</a></>
          : recent.length ? <><p>Pick one to start the timer.</p><div className="read-picks">{recent.map((s) => <button key={s.id} onClick={() => ath.read(s)}><Cover source={s} /><span><strong>{s.title}</strong><small>{placeText(s)}</small></span><Icon name="play" /></button>)}</div></>
          : <><p>Add a book or article to time your reading.</p><button onClick={() => ath.add({ kind: "book" })}>Add a book</button></>}
      </section>}
    <section className="panel"><h2>Past sessions</h2>
      {!ath.rows.length ? <p className="muted">Finished reading sessions show up here.</p> : <>
        <table className="lib-past"><thead><tr><th>Date</th><th>Reading</th><th>Duration</th></tr></thead><tbody>
          {ath.rows.slice(0, shown).map((r) => {
            const s = ath.sources.find((x) => x.id === r.source);
            return <tr key={r.id}><td>{dayName(r.at)}</td><td>{s ? s.deleted ? s.title : <a href={hrefs.book(s.id)}>{s.title}</a> : "Reading"}{r.chapter ? ` · ${chapterLabel(r.chapter)}` : ""}</td>
              <td>{duration(r.ms)}{r.held && <a href="#/sanctuary"> Over 3 hours: check it</a>}</td></tr>;
          })}</tbody></table>
        {ath.rows.length > shown && <button onClick={() => setShown(shown + 40)}>Show more</button>}</>}
    </section>
  </>;
}

function Now({ ath, session, source, onFinish }: { ath: Ath; session: SessionView; source: Source | null; onFinish: (r: { session: string; source: Source; ms: number }) => void }) {
  const now = Math.max(useNow(1000), Date.now());
  const running = session.state === "running";
  const ms = focusMs(session.events, now);
  return <section className="panel reading-now">
    <div className="reading-dial" aria-hidden="true">
      <InstrumentLayer><circle cx="100" cy="100" r="98" opacity=".3" /><circle cx="100" cy="100" r="90" opacity=".35" /><circle cx="100" cy="100" r="42" opacity=".3" />
        <circle cx="100" cy="100" r="94" pathLength="360" strokeWidth="5" strokeDasharray=".6 5.4" />
        <circle cx="100" cy="100" r="66" pathLength="60" strokeWidth="11" strokeDasharray=".82 .18" opacity=".22" />
        {/* One segment a minute, round the hour. */}
        <circle cx="100" cy="100" r="66" pathLength="60" strokeWidth="11" strokeDasharray={`${Array.from({ length: Math.floor(ms / 60_000) % 60 }, () => ".82 .18").join(" ")} 0 60`} transform="rotate(-90 100 100)" /></InstrumentLayer>
      <InstrumentLayer motion={running ? "spin" : ""}><circle cx="100" cy="100" r="82" pathLength="100" strokeWidth="2" strokeDasharray="12 3 6 4" /></InstrumentLayer>
      <Icon name="athena" /></div>
    <div><h2>{running ? "Reading now" : "Paused"}</h2>
      {source ? <p className="reading-title">{source.title}{source.chapter ? ` · Chapter ${source.chapter}` : ""}</p>
        : <label>What are you reading?<SourceSelect ath={ath} none="Choose a book or article" value={null} onChange={(id) => { if (id) void ath.run(() => write(db, "reading.set", session.id, { source: id, chapter: ath.sources.find((s) => s.id === id)?.chapter ?? null })); }} /></label>}
      <div className="reading-clock" role="timer" aria-live="off">{clock(ms)}</div>
      <div className="acts">
        <button onClick={() => { const at = Date.now(); void ath.run(() => (running ? pauseSession : resumeSession)(db, session.id, at)); }}>{running ? "Pause" : "Resume"}</button>
        <button className="primary" onClick={() => { const at = Date.now(); void ath.run(() => finishSession(db, session.id, at)).then((ok) => { if (ok && source && !source.deleted) onFinish({ session: session.id, source, ms: focusMs(session.events, at) }); }); }}>✓ Finish</button>
      </div></div>
  </section>;
}

/** Asked after the session is safely finished, so closing it loses nothing. */
function Reached({ ath, session, source, ms, onDone }: { ath: Ath; session: string; source: Source; ms: number; onDone: () => void }) {
  const [chapter, setChapter] = useState(String(source.chapter ?? ""));
  const book = source.type === "book";
  const save = (done: boolean, then?: string) => { const n = Math.floor(Number(chapter)); void ath.run(() => markReached(db, session, source.id, { chapter: book && n > 0 && n < 1000 ? n : null, done })).then((ok) => { if (ok) { onDone(); if (then) location.hash = then; } }); };
  return <section className="panel start"><h2>{duration(ms)} saved</h2>
    <p>{book ? `Which chapter of ${source.title} are you on now?` : `Did you finish ${source.title}?`}</p>
    <form className="acts" onSubmit={(e) => { e.preventDefault(); save(false); }}>
      {book && <input autoFocus aria-label="Chapter reached" type="number" min={1} max={999} value={chapter} onChange={(e) => setChapter(e.target.value)} />}
      <button className="primary">{book ? "Save my place" : "Not yet"}</button>
      <button type="button" onClick={() => save(true)}>{book ? "I finished the book" : "Finished"}</button>
      <button type="button" onClick={() => save(false, hrefs.newNote("note", source.id, book ? Number(chapter) || null : null))}>Write a note</button></form>
  </section>;
}
