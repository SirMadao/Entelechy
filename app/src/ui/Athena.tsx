/**
 * Athena: Dan's library of books, articles, notes, characters and quotes
 * (D-078, research/R13). Which page is open is in the address
 * (#/athena?book=…), so Back works and other modules can link straight in.
 */
import { liveQuery } from "dexie";
import { useCallback, useEffect, useRef, useState } from "react";
import { chapterLabel, readingRows, searchAthena, siteOf, trail, type AthenaData, type Entry, type EntryType, type Folder, type ReadingRow, type Source } from "../../../shared/src/athena";
import { addDays } from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";
import { needsSettling } from "../../../shared/src/timer";
import { loadAthena, remove, saveFolder, startReading } from "../db/athena";
import { LAST_SEEN, loadSessions, type SessionView } from "../db/timer";
import { deviceId, getMeta, setMeta } from "../db/write";
import { db, sync } from "../state";
import { AddDialog, type AddRequest } from "./AthenaAdd";
import { BookPage, SourceDialog } from "./AthenaBook";
import { NotePage } from "./AthenaNote";
import { QuotesPage } from "./AthenaQuotes";
import { ReadingPage } from "./AthenaReading";
import { duration } from "./format";
import { Icon } from "./Icon";
import { useNamePage } from "./pageTitle";
import { Loading } from "./Shell";
import "./Athena.css";

export interface Ath extends AthenaData {
  rows: ReadingRow[];
  /** This device's unfinished session, whatever it is for. */
  open: SessionView | null;
  add: (request?: AddRequest) => void;
  /** Runs a change: saves it, syncs, and shows any problem at the top of the page. */
  run: (work: () => Promise<unknown>) => Promise<boolean>;
  read: (source: Source) => void;
}

const at = (query: string) => `#/athena${query ? `?${query}` : ""}`;
export const hrefs = {
  home: at(""), library: at("view=library"), notes: at("view=notes"), quotes: at("view=quotes"), reading: at("view=reading"),
  book: (id: string) => at(`book=${id}`), note: (id: string) => at(`note=${id}`), folder: (id: string) => at(`folder=${id}`), quote: (id: string) => at(`quote=${id}`),
  newNote: (type: "note" | "character", source?: string, chapter?: number | null) => at(`note=new&type=${type}${source ? `&book=${source}` : ""}${chapter ? `&chapter=${chapter}` : ""}`),
};
export const entryHref = (e: Entry) => (e.type === "quote" ? hrefs.quote(e.id) : hrefs.note(e.id));

/** The part of the address after "?", counted so that opening the same page twice still starts it afresh. */
function useQuery() {
  const now = () => new URLSearchParams(location.hash.split("?")[1] ?? "");
  const [state, setState] = useState(() => ({ q: now(), n: 0 }));
  useEffect(() => {
    const on = () => { if (location.hash.startsWith("#/athena")) setState((s) => ({ q: now(), n: s.n + 1 })); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return state;
}

async function read(me: string) {
  const [data, { sessions }] = await Promise.all([loadAthena(db), loadSessions(db)]);
  return {
    ...data,
    rows: readingRows(sessions.filter((s) => s.state === "finished" && !s.discarded), data.reading),
    open: sessions.find((s) => s.deviceId === me && s.state !== "finished" && !s.discarded) ?? null,
  };
}

const TABS = [["home", "Home"], ["library", "Library"], ["notes", "Notes"], ["quotes", "Quotes"], ["reading", "Reading"]] as const;

export default function Athena() {
  const { q, n } = useQuery();
  const [data, setData] = useState<Awaited<ReturnType<typeof read>>>();
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<{ text: string; href: string } | null>(null);
  const [adding, setAdding] = useState<AddRequest | null>(null);
  const settled = useRef(false);

  useEffect(() => {
    // Asked for first: it is made on first use, and a live query may only read.
    let sub: { unsubscribe(): void } | undefined, live = true;
    void deviceId(db).then((me) => {
      if (live) sub = liveQuery(() => read(me)).subscribe({ next: setData, error: () => setError("Could not read your library. Reload to try again.") });
    });
    return () => { live = false; sub?.unsubscribe(); };
  }, []);

  // A session left running a while ago is settled in Sanctuary, as from Cockpit. Otherwise note that Dan is here.
  const open = data?.open;
  useEffect(() => {
    if (!open) return;
    let timer: ReturnType<typeof setInterval> | undefined, live = true;
    const mark = () => void setMeta(db, LAST_SEEN, Date.now());
    void (async () => {
      const lastSeen = await getMeta<number>(db, LAST_SEEN);
      if (!live) return;
      if (!settled.current && lastSeen !== undefined && needsSettling(open.events, lastSeen, Date.now())) { location.hash = "#/sanctuary"; return; }
      settled.current = true;
      mark();
      timer = setInterval(() => document.visibilityState === "visible" && mark(), 15_000);
      document.addEventListener("visibilitychange", mark);
    })();
    return () => { live = false; clearInterval(timer); document.removeEventListener("visibilitychange", mark); };
  }, [open?.id]);

  const add = useCallback((request: AddRequest = {}) => setAdding(request), []);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "n" || e.ctrlKey || e.metaKey || e.altKey || e.repeat || document.querySelector("dialog[open]")) return;
      if (e.target instanceof Element && e.target.closest("input,textarea,select,[contenteditable]")) return;
      e.preventDefault();
      add();
    };
    document.addEventListener("keydown", on);
    return () => document.removeEventListener("keydown", on);
  }, [add]);
  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(null), 6000);
    return () => clearTimeout(t);
  }, [saved]);

  const run = useCallback(async (work: () => Promise<unknown>) => {
    setError("");
    try { await work(); sync.soon(); return true; } catch (err) { setError(err instanceof Error ? err.message : String(err)); return false; }
  }, []);

  if (!data) return error ? <p role="alert" className="error">{error}</p> : <Loading />;
  const ath: Ath = {
    ...data, add, run,
    read: (source) => {
      if (data.open) { location.hash = data.reading.has(data.open.id) ? hrefs.reading : "#/sanctuary"; return; }
      void run(() => startReading(db, source)).then((ok) => { if (ok) location.hash = hrefs.reading; });
    },
  };
  const source = data.sources.find((s) => s.id === q.get("book") && !s.deleted);
  const note = q.get("note");
  const view = note ? "notes" : q.has("quote") ? "quotes" : q.has("book") || q.has("folder") ? "library" : q.get("view") ?? "home";
  const tab = TABS.some(([t]) => t === view) ? view : "home";
  const folder = q.get("folder");

  return (
    <div className="athena">
      <div className="lib-bar">
        <nav aria-label="Athena sections">
          {TABS.map(([t, label]) => <a key={t} href={hrefs[t]} aria-current={t === tab ? "page" : undefined}>{label}</a>)}
        </nav>
        <button className="primary" onClick={() => add(source ? { source: source.id } : {})}>+ Add <kbd aria-hidden="true">N</kbd></button>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div role="status" className="lib-saved">{saved && <>{saved.text} <a href={saved.href} onClick={() => setSaved(null)}>Open</a></>}</div>
      {note ? <NotePage key={n} ath={ath} q={q} />
        : source ? <BookPage key={source.id} ath={ath} source={source} />
        : folder ? <FolderPage key={folder} ath={ath} id={folder} />
        : tab === "library" ? <Library ath={ath} />
        : tab === "notes" ? <Notes ath={ath} />
        : tab === "quotes" ? <QuotesPage key={q.get("quote") ?? ""} ath={ath} focus={q.get("quote")} />
        : tab === "reading" ? <ReadingPage ath={ath} />
        : <Home ath={ath} />}
      {adding && <AddDialog ath={ath} request={adding} onClose={() => setAdding(null)} onSaved={setSaved} />}
    </div>
  );
}

/* ---------- pieces the pages share ---------- */

const day = (at: number) => {
  const d = dayKey(at), today = dayKey(Date.now());
  if (d === today) return "Today";
  if (d === addDays(today, -1)) return "Yesterday";
  return new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", day: "numeric", month: "short", ...(d.slice(0, 4) !== today.slice(0, 4) ? { year: "numeric" } : {}) }).format(at);
};
export { day as dayName };

const KIND: Record<EntryType, string> = { note: "Note", character: "Character", quote: "Quote" };

/** Newest writing first, with a button for more so a long library stays quick. */
export function Writing({ ath, entries, empty, showSource = true }: { ath: Ath; entries: readonly Entry[]; empty: string; showSource?: boolean }) {
  const [shown, setShown] = useState(30);
  if (!entries.length) return <p className="muted">{empty}</p>;
  return <>
    <ul className="writing">{entries.slice(0, shown).map((e) => {
      const s = ath.sources.find((x) => x.id === e.source);
      const from = [showSource && s?.title, chapterLabel(e.chapter), e.type === "quote" && e.credit].filter(Boolean).join(" · ");
      return <li key={e.id} data-type={e.type}>
        <a href={entryHref(e)}>
          <span className="kind">{KIND[e.type]}</span>
          <span className="body">
            {e.title && <strong>{e.title}</strong>}
            {e.text.trim() && <span className="excerpt">{e.type === "quote" ? `“${e.text}”` : e.text.slice(0, 400)}</span>}
            {from && <small>{from}</small>}
          </span>
          <time>{day(e.updatedAt)}</time>
        </a>
      </li>;
    })}</ul>
    {entries.length > shown && <button onClick={() => setShown(shown + 60)}>Show more</button>}
  </>;
}

export function Cover({ source }: { source: Source }) {
  const tint = [...source.id].reduce((n, c) => n + c.charCodeAt(0), 0) % 4;
  return <span className="cover" data-tint={tint} data-type={source.type} aria-hidden="true"><b>{source.title}</b><i>{source.author || siteOf(source.url)}</i></span>;
}

export const placeText = (s: Source) => s.done ? "Finished" : s.chapter ? `Chapter ${s.chapter}${s.chapters ? ` of ${s.chapters}` : ""}` : s.type === "book" ? "Not started" : siteOf(s.url) || "Article";

function Trail({ ath, source }: { ath: Ath; source: Source }) {
  const bars = trail(source, ath.entries);
  if (!bars.length) return null;
  return <div className="trail" aria-hidden="true">{bars.map((lit, i) => <i key={i} data-lit={lit || undefined} />)}<b /><em /></div>;
}

function Sources({ sources }: { sources: readonly Source[] }) {
  return <ul className="shelf">{sources.map((s) => <li key={s.id}><a href={hrefs.book(s.id)}>
    <Cover source={s} /><strong>{s.title}</strong><small>{placeText(s)}</small></a></li>)}</ul>;
}

function Results({ ath, query }: { ath: Ath; query: string }) {
  const found = searchAthena(ath, query);
  return <section className="panel"><h2>Results</h2>
    {found.sources.length > 0 && <Sources sources={found.sources} />}
    {(found.entries.length > 0 || !found.sources.length) && <Writing ath={ath} entries={found.entries} empty="Nothing matches those words." />}
  </section>;
}

export const Search = ({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) =>
  <input type="search" className="lib-search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} />;

/* ---------- Home ---------- */

const FILTERS: [EntryType | "all", string][] = [["all", "All"], ["note", "Notes"], ["character", "Characters"], ["quote", "Quotes"]];
function Recent({ ath, title, entries, empty }: { ath: Ath; title: string; entries: readonly Entry[]; empty: string }) {
  const [type, setType] = useState<EntryType | "all">("all");
  return <section className="panel">
    <div className="panel-head"><h2>{title}</h2><div className="scope kinds" role="group" aria-label="Show">
      {FILTERS.map(([t, label]) => <button key={t} aria-pressed={type === t} onClick={() => setType(t)}>{label}</button>)}</div></div>
    <Writing key={type} ath={ath} entries={entries.filter((e) => type === "all" || e.type === type)} empty={empty} />
  </section>;
}

function Home({ ath }: { ath: Ath }) {
  const [query, setQuery] = useState("");
  const reads = ath.sources.filter((s) => !s.deleted && !s.done);
  const [now, ...others] = reads;
  const readingNow = ath.open && ath.reading.has(ath.open.id);
  const from = addDays(dayKey(Date.now()), -6);
  const week = ath.rows.filter((r) => dayKey(r.at) >= from);
  const ms = week.reduce((sum, r) => sum + r.ms, 0);
  const xp = week.reduce((sum, r) => sum + (r.held ? 0 : Math.floor(r.ms / 60_000)), 0);
  return <>
    <Search value={query} onChange={setQuery} label="Search titles, notes and quotes" />
    {query.trim() ? <Results ath={ath} query={query} /> : <>
      {now ? <section className="panel lib-reading">
        <div className="now-reading">
          <h2>Pick up where you left it</h2>
          <h3><a href={hrefs.book(now.id)}>{now.title}</a></h3>
          {now.author && <p className="muted">{now.author}</p>}
          <Trail ath={ath} source={now} />
          <strong className="place">{placeText(now)}</strong>
          <div className="acts">
            <button className="primary" onClick={() => ath.read(now)}><Icon name="play" />{readingNow ? "Open the timer" : "Start reading"}</button>
            <a className="button" href={hrefs.newNote("note", now.id, now.chapter)}>Add note</a>
            <button onClick={() => ath.add({ kind: "quote", source: now.id })}>Quote</button>
          </div>
        </div>
        <ul className="others">
          {others.slice(0, 2).map((s) => <li key={s.id}><div><strong><a href={hrefs.book(s.id)}>{s.title}</a></strong><small>{s.author}</small></div>
            <button onClick={() => ath.read(s)} aria-label={`Read ${s.title}`}>Read</button><Trail ath={ath} source={s} /><span className="place">{placeText(s)}</span></li>)}
          <li className="all"><a href={hrefs.library}>All books and articles →</a></li>
        </ul>
      </section> : <section className="panel start"><h2>What are you reading?</h2>
        <p>Add a book or a link and your notes, characters and quotes will gather around it. You can also just write.</p>
        <div className="acts"><button className="primary" onClick={() => ath.add({ kind: "book" })}>Add a book</button><button onClick={() => ath.add({ kind: "link" })}>Add a link</button><a className="button" href={hrefs.newNote("note")}>Just write</a></div>
      </section>}
      <div className="lib-lower">
        <Recent ath={ath} title="Recent writing" entries={ath.entries} empty="Notes, characters and quotes you save show up here." />
        <div>
          <Folders ath={ath} />
          <section className="panel"><h2>Reading, last 7 days</h2>
            <a className="week-read" href={hrefs.reading}><strong>{duration(ms)}</strong><span>{week.length} {week.length === 1 ? "session" : "sessions"}<br />+{xp} focus XP</span></a></section>
        </div>
      </div>
    </>}
  </>;
}

/* ---------- Folders ---------- */

const inFolder = (ath: Ath, id: string) => ({
  sources: ath.sources.filter((s) => !s.deleted && (s.folder ?? "none") === id),
  // A book's writing is found through the book, so only loose or separately filed writing is listed.
  entries: ath.entries.filter((e) => e.folder ? e.folder === id : id === "none" && !ath.sources.some((s) => s.id === e.source && !s.deleted) && e.type !== "quote"),
});

function Folders({ ath }: { ath: Ath }) {
  const [name, setName] = useState<string | null>(null);
  const count = (id: string) => { const f = inFolder(ath, id); return f.sources.length + f.entries.length; };
  return <section className="panel"><div className="panel-head"><h2>Folders</h2>{name === null && <button onClick={() => setName("")}>New folder</button>}</div>
    {name !== null && <form className="inline-form" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void ath.run(() => saveFolder(db, { name })).then((ok) => ok && setName(null)); }}>
      <input autoFocus aria-label="Folder name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
      <button className="primary" disabled={!name.trim()}>Save</button><button type="button" onClick={() => setName(null)}>Cancel</button></form>}
    <ul className="folders">{[...ath.folders, { id: "none", name: "Not filed" } as Folder].map((f) =>
      <li key={f.id}><a href={hrefs.folder(f.id)}>{f.name}<span>{count(f.id)}</span></a></li>)}</ul>
  </section>;
}

function FolderPage({ ath, id }: { ath: Ath; id: string }) {
  const folder = ath.folders.find((f) => f.id === id);
  const [name, setName] = useState<string | null>(null);
  const { sources, entries } = inFolder(ath, id);
  const title = id === "none" ? "Not filed" : folder?.name ?? "Folder";
  useNamePage(title);
  if (!folder && id !== "none") return <section className="panel"><p>This folder has been deleted. What was in it is under <a href={hrefs.folder("none")}>Not filed</a>.</p></section>;
  return <section className="panel">
    <div className="panel-head"><h2>{sources.length + entries.length} in here</h2>{folder && name === null && <div className="acts">
      <button onClick={() => setName(folder.name)}>Rename</button>
      <button className="danger" onClick={() => { if (window.confirm(`Delete the folder ${folder.name}? Everything in it is kept, under Not filed.`)) void ath.run(() => remove(db, "folder", id)).then(() => { location.hash = hrefs.home; }); }}>Delete</button></div>}</div>
    {name !== null && <form className="inline-form" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void ath.run(() => saveFolder(db, { name }, id)).then((ok) => ok && setName(null)); }}>
      <input autoFocus aria-label="Folder name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /><button className="primary" disabled={!name.trim()}>Save</button></form>}
    {sources.length > 0 && <Sources sources={sources} />}
    {(entries.length > 0 || !sources.length) && <Writing ath={ath} entries={entries} empty="Nothing here yet. Choose this folder in a book's or note's details." />}
  </section>;
}

/* ---------- Library and Notes ---------- */

const SHELVES = [["book", "Books"], ["article", "Articles"], ["done", "Finished"]] as const;
function Library({ ath }: { ath: Ath }) {
  const [picked, setShelf] = useState<(typeof SHELVES)[number][0] | null>(null);
  const [editing, setEditing] = useState(false);
  useNamePage("Library");
  const on = (id: string) => ath.sources.filter((s) => !s.deleted && (id === "done" ? s.done : s.type === id && !s.done));
  // Opens on the first shelf with something on it, so a library of articles does not look empty.
  const shelf = picked ?? SHELVES.find(([id]) => on(id).length)?.[0] ?? "book";
  const list = on(shelf);
  return <section className="panel">
    <div className="panel-head"><div className="scope kinds" role="group" aria-label="Shelf">{SHELVES.map(([id, label]) => <button key={id} aria-pressed={shelf === id} onClick={() => setShelf(id)}>{label}</button>)}</div>
      {shelf !== "done" && <button onClick={() => setEditing(true)}>{shelf === "book" ? "Add a book" : "Add an article"}</button>}</div>
    {list.length ? <Sources sources={list} /> : <p className="muted">{shelf === "done" ? "Books and articles you finish move here." : shelf === "book" ? "No books yet." : "No articles yet. Paste a Substack link with + Add."}</p>}
    {editing && <SourceDialog ath={ath} source={null} type={shelf === "article" ? "article" : "book"} onClose={() => setEditing(false)} />}
  </section>;
}

function Notes({ ath }: { ath: Ath }) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState<"all" | "note" | "character">("all");
  useNamePage("Notes");
  const found = query.trim() ? searchAthena(ath, query).entries : ath.entries;
  return <section className="panel">
    <div className="panel-head"><div className="scope kinds" role="group" aria-label="Show">
      {FILTERS.slice(0, 3).map(([t, label]) => <button key={t} aria-pressed={type === t} onClick={() => setType(t as typeof type)}>{label}</button>)}</div>
      <div className="acts"><a className="button" href={hrefs.newNote("note")}>New note</a><a className="button" href={hrefs.newNote("character")}>New character</a></div></div>
    <Search value={query} onChange={setQuery} label="Search notes" />
    <Writing key={type + query} ath={ath} entries={found.filter((e) => e.type !== "quote" && (type === "all" || e.type === type))} empty={query.trim() ? "Nothing matches those words." : "Nothing written yet."} />
  </section>;
}
