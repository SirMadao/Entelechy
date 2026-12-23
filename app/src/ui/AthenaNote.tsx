/**
 * The writing desk: every note and character down one side, the open one ready
 * to write in beside it, and its book on a wide screen. Writing saves by itself.
 * On a phone the list and the page are one at a time.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { chapterLabel, creditOf, MAX_ENTRY_TEXT, MAX_ENTRY_TITLE, randomQuote, searchAthena, wordCount, type Entry, type EntryBody } from "../../../shared/src/athena";
import { newId } from "../../../shared/src/ids";
import { EMPTY_ENTRY, remove, saveEntry } from "../db/athena";
import { db, sync } from "../state";
import { dayName, headOf, hrefs, placeText, Search, type Ath } from "./Athena";
import { SourceSelect } from "./AthenaAdd";
import { Cover } from "./AthenaArt";
import { Icon } from "./Icon";
import { useNamePage } from "./pageTitle";

/** Each save is a whole new record, so wait for a pause in typing rather than saving every letter. */
const PAUSE_MS = 4000;

const SHOW = [["all", "All"], ["note", "Notes"], ["character", "Characters"]] as const;
/** Writing grouped by what it is about, the most recently touched group first. */
function groups(ath: Ath, list: readonly Entry[]): { id: string; name: string; entries: Entry[] }[] {
  const by = new Map<string, Entry[]>();
  for (const e of list) by.set(e.source ?? "", [...(by.get(e.source ?? "") ?? []), e]);
  return [...by].map(([id, entries]) => ({ id, name: ath.sources.find((s) => s.id === id)?.title ?? "Loose notes", entries }));
}

export function Desk({ ath, q, n }: { ath: Ath; q: URLSearchParams; n: number }) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState<(typeof SHOW)[number][0]>("all");
  const [shown, setShown] = useState(60);
  const writing = ath.entries.filter((e) => e.type !== "quote");
  const asked = q.get("note");
  // With nothing asked for, the last thing written is open. It is kept, or the page would change under Dan when another device saves.
  const [latest] = useState(() => writing[0]?.id ?? null);
  const open = asked ?? (writing.some((e) => e.id === latest) ? latest : writing[0]?.id ?? null);
  const [here, setHere] = useState<string | null>(null);
  const found = (query.trim() ? searchAthena(ath, query).entries : writing).filter((e) => e.type !== "quote" && (type === "all" || e.type === type));
  const listed = groups(ath, found.slice(0, shown));
  const titled = listed.length > 1 || !!listed[0]?.id;
  useNamePage("Notes");
  return <div className="desk" data-open={asked ? "" : undefined}>
    <aside className="panel desk-list" aria-label="Your notes">
      <div className="desk-top"><Search value={query} onChange={setQuery} label="Search notes" />
        <a className="button" href={hrefs.newNote(type === "character" ? "character" : "note")} aria-label={type === "character" ? "New character" : "New note"} title={type === "character" ? "New character" : "New note"}>+</a></div>
      <div className="desk-show" role="group" aria-label="Show">{SHOW.map(([t, label]) => <button key={t} aria-pressed={type === t} onClick={() => setType(t)}>{label}<small>{t === "all" ? writing.length : writing.filter((e) => e.type === t).length}</small></button>)}</div>
      <div className="desk-scroll">
        {listed.map((g) => <section key={g.id}>{titled && <h3>{g.name}</h3>}
          <ul>{g.entries.map((e) => <li key={e.id} data-type={e.type}><a href={hrefs.note(e.id)} aria-current={(here ?? open) === e.id ? "page" : undefined}>
            <strong>{headOf(e)}</strong>
            {e.title && e.text.trim() && <span className="peek">{e.text.trim().slice(0, 160)}</span>}
            <small><Icon name={e.type === "character" ? "character" : "note"} />{[chapterLabel(e.chapter), dayName(e.updatedAt)].filter(Boolean).join(" · ")}</small></a></li>)}</ul></section>)}
        {!found.length && <p className="muted">{query.trim() ? "Nothing matches those words." : type === "character" ? "No characters yet. Press + to add one." : "Your notes will line up here."}</p>}
        {found.length > shown && <button onClick={() => setShown(shown + 120)}>Show more</button>}
      </div>
    </aside>
    {open ? <NotePage key={asked ? n : open} ath={ath} asked={open} q={q} onOpen={setHere} />
      : <section className="panel desk-empty"><Icon name="note" /><h2>Nothing written yet</h2><p>Start with a thought about a book, a character or something you read. It saves as you type.</p>
        <div className="acts"><a className="button primary" href={hrefs.newNote("note")}>Write a note</a><a className="button" href={hrefs.newNote("character")}>Describe a character</a></div></section>}
  </div>;
}

function NotePage({ ath, q, asked, onOpen }: { ath: Ath; q: URLSearchParams; asked: string; onOpen: (id: string | null) => void }) {
  const [id] = useState(() => (asked === "new" ? newId() : asked));
  const entry = ath.entries.find((e) => e.id === id);
  const [draft, setDraft] = useState<EntryBody | null>(() => entry ?? (asked === "new" ? {
    ...EMPTY_ENTRY, type: q.get("type") === "character" ? "character" : "note",
    source: ath.sources.find((s) => s.id === q.get("book"))?.id ?? null, chapter: Number(q.get("chapter")) || null,
  } : null));
  const [menu, setMenu] = useState(false);
  const more = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const outside = (e: PointerEvent) => { if (!more.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [menu]);
  const [state, setState] = useState<"saved" | "typing" | "empty" | "failed">(entry ? "saved" : "empty");
  const [roll] = useState(() => Math.random());
  useEffect(() => { onOpen(id); return () => onOpen(null); }, [id, onOpen]);
  const latest = useRef(draft);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const commit = useCallback(async () => {
    clearTimeout(timer.current);
    const body = latest.current;
    if (!dirty.current || !body || !(body.text.trim() || body.title.trim())) return;
    dirty.current = false;
    try {
      await saveEntry(db, body, id);
      sync.soon();
      if (!dirty.current) setState("saved");
      // A new note now has an address of its own, so a reload comes back to it.
      if (location.hash.includes("note=new")) history.replaceState(null, "", hrefs.note(id));
    } catch (err) {
      console.error("Could not save this note", err);
      dirty.current = true;
      setState("failed");
    }
  }, [id]);

  const change = (part: Partial<EntryBody>, now = false) => {
    const next = { ...latest.current!, ...part };
    latest.current = next;
    dirty.current = true;
    setDraft(next);
    setState(next.text.trim() || next.title.trim() ? "typing" : "empty");
    clearTimeout(timer.current);
    if (now) void commit();
    else timer.current = setTimeout(() => void commit(), PAUSE_MS);
  };

  // Leaving the page, the app or the screen saves at once.
  useEffect(() => {
    const leave = () => void commit();
    document.addEventListener("visibilitychange", leave);
    window.addEventListener("pagehide", leave);
    return () => { document.removeEventListener("visibilitychange", leave); window.removeEventListener("pagehide", leave); leave(); };
  }, [commit]);
  // Take in a change from another device, unless Dan is part-way through his own.
  useEffect(() => {
    const mine = latest.current;
    if (!entry || dirty.current || (mine && mine.text === entry.text && mine.title.trim() === entry.title && mine.source === entry.source && mine.chapter === entry.chapter && mine.folder === entry.folder && mine.type === entry.type)) return;
    latest.current = entry;
    setDraft(entry);
  }, [entry]);

  const source = ath.sources.find((s) => s.id === draft?.source);
  const quote = useMemo(() => {
    const about = source ? ath.entries.filter((e) => e.source === source.id) : [];
    return randomQuote(about, roll) ?? randomQuote(ath.entries, roll);
  }, [ath.entries, source?.id, roll]);
  // Nothing on screen but the page.
  const [alone, setAlone] = useState(false);
  useEffect(() => {
    if (!alone) return;
    document.documentElement.dataset.writing = "";
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector("dialog[open]")) setAlone(false); };
    document.addEventListener("keydown", esc);
    return () => { delete document.documentElement.dataset.writing; document.removeEventListener("keydown", esc); };
  }, [alone]);
  if (!draft) return <section className="panel"><p>This note has been deleted. <a href={hrefs.notes}>Go to your notes</a></p></section>;

  const character = draft.type === "character";
  const next = draft.chapter ? draft.chapter + 1 : null;
  const nextNote = next && ath.entries.find((e) => e.type === "note" && e.source === draft.source && e.chapter === next);
  return <>
    <section className="panel note" data-type={draft.type}>
      <div className="note-bar">
        <a className="note-back" href={hrefs.notes}><Icon name="back" />Notes</a>
        <span className="note-kind"><Icon name={draft.type === "character" ? "character" : "note"} />{character ? "Character" : chapterLabel(draft.chapter, true) || "Note"}</span>
        <span className="save-state" data-state={state} role="status">{{ saved: "✓ Saved", typing: "Saving…", empty: "", failed: "Not saved. Keep this page open." }[state]}</span>
        <button className="note-alone" aria-pressed={alone} aria-label={alone ? "Leave full screen" : "Write full screen"} title={alone ? "Leave full screen (Esc)" : "Write full screen"} onClick={() => setAlone(!alone)}><Icon name="expand" />{alone ? "Done" : ""}</button>
        <div className="note-more" ref={more} onKeyDown={(e) => { if (e.key === "Escape" && menu) { e.stopPropagation(); setMenu(false); } }}>
          <button aria-expanded={menu} aria-label="Note options" title="Note options" onClick={() => setMenu(!menu)}>⋯</button>
          {menu && <div className="more-menu" role="group" aria-label="Note options">
            <label>Which book or article is it about?<SourceSelect ath={ath} value={draft.source} onChange={(id) => change({ source: id, chapter: null }, true)} /></label>
            {source?.type === "book" && !character && <label>Chapter<input type="number" min={1} max={999} value={draft.chapter ?? ""} onChange={(e) => { const n = Math.floor(Number(e.target.value)); change({ chapter: n > 0 && n < 1000 ? n : null }); }} /></label>}
            <label>Keep it in a folder<select value={draft.folder ?? ""} onChange={(e) => change({ folder: e.target.value || null }, true)}><option value="">{source?.folder ? "Same folder as its book" : "No folder"}</option>{ath.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></label>
            <label>This is a<select value={draft.type} onChange={(e) => change({ type: e.target.value as "note" | "character" }, true)}><option value="note">Note</option><option value="character">Character</option></select></label>
            {entry && <button className="danger" onClick={() => {
              if (!window.confirm(`Delete this ${character ? "character" : "note"}?`)) return;
              clearTimeout(timer.current);
              dirty.current = false;
              void ath.run(() => remove(db, "entry", id)).then((ok) => { if (ok) location.hash = source && !source.deleted ? hrefs.book(source.id) : hrefs.notes; });
            }}>Delete this {character ? "character" : "note"}</button>}
          </div>}
        </div>
      </div>
      <div className="note-sheet">
        <input className="note-title" aria-label={character ? "Character's name" : "Title"} placeholder={character ? "Their name" : draft.chapter ? "Name this chapter" : "Title"} maxLength={MAX_ENTRY_TITLE}
          value={draft.title} onChange={(e) => change({ title: e.target.value })} onBlur={() => void commit()} />
        {source && <p className="note-from">{source.deleted ? source.title : <a href={hrefs.book(source.id)}>{source.title}</a>}{draft.chapter ? ` / ${chapterLabel(draft.chapter, true)}` : ""}</p>}
        <textarea className="note-text" aria-label={character ? "About them" : "Note"} autoFocus={asked === "new"} maxLength={MAX_ENTRY_TEXT} placeholder={character ? "Who are they, and what do they want?" : "Write freely…"} value={draft.text}
          onChange={(e) => change({ text: e.target.value })} onBlur={() => void commit()} />
      </div>
      <div className="note-foot"><span>{wordCount(draft.text)} {wordCount(draft.text) === 1 ? "word" : "words"}</span>
        <div className="acts">
          {next && source && !source.deleted && !character && <a className="button" href={nextNote ? hrefs.note(nextNote.id) : hrefs.newNote("note", source.id, next)}>{nextNote ? "Next chapter →" : "+ Next chapter"}</a>}</div></div>
    </section>
    <div className="desk-side">
      {source && <section className="panel side-book">
        <a href={source.deleted ? undefined : hrefs.book(source.id)}><Cover source={source} /><strong>{source.title}</strong><small>{placeText(source)}</small></a>
        {!source.deleted && <button onClick={() => { void commit(); ath.read(source); }}><Icon name="play" />Start reading</button>}</section>}
      {quote && <section className="panel side-quote"><h2>A quote you saved</h2><blockquote>“{quote.text}”</blockquote><a href={hrefs.quote(quote.id)}>{creditOf(quote, ath.sources) || "Open quote"}</a></section>}
    </div>
  </>;
}
