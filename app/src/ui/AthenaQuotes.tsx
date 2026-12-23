/** Quotes: sections down the side, as Dan had them in Euly, with search and favourites. */
import { useState } from "react";
import { creditOf, MAX_CREDIT, MAX_ENTRY_TEXT, searchAthena, type Entry, type Section } from "../../../shared/src/athena";
import { remove, saveEntry, saveSection } from "../db/athena";
import { db } from "../state";
import { Search, type Ath } from "./Athena";
import { SectionSelect, SourceSelect } from "./AthenaAdd";
import { useNamePage } from "./pageTitle";

export function QuotesPage({ ath, focus }: { ath: Ath; focus: string | null }) {
  const [picked, setPicked] = useState("all");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [naming, setNaming] = useState<Section | "new" | null>(null);
  const [shown, setShown] = useState(40);
  useNamePage("Quotes");

  const quotes = ath.entries.filter((e) => e.type === "quote").sort((a, b) => b.createdAt - a.createdAt || (a.id < b.id ? 1 : -1));
  const within = (id: string) => quotes.filter((e) => id === "all" || (id === "fav" ? e.favourite : e.section === id));
  const hits = query.trim() ? new Set(searchAthena(ath, query).entries.map((e) => e.id)) : null;
  const list = within(picked).filter((e) => !hits || hits.has(e.id));
  // A link to one quote puts it first.
  const linked = focus && picked === "all" && !hits ? list.find((e) => e.id === focus) : undefined;
  const ordered = linked ? [linked, ...list.filter((e) => e !== linked)] : list;
  const places = [{ id: "all", emoji: "📚", name: "All quotes" }, { id: "fav", emoji: "⭐", name: "Favourites" }, ...ath.sections];
  const current = ath.sections.find((s) => s.id === picked);
  const pick = (id: string) => { setPicked(id); setEditing(null); setShown(40); };

  return <>
    <p className="lib-hint">Cockpit picks a quote at <strong>random</strong>.</p>
    <div className="quotes-page">
      <nav className="panel sections" aria-label="Quote sections">
        {places.map((s) => <button key={s.id} aria-pressed={picked === s.id} onClick={() => pick(s.id)}><span aria-hidden="true">{s.emoji}</span>{s.name}<small>{within(s.id).length}</small></button>)}
        <button className="new-section" onClick={() => setNaming("new")}>+ New section</button>
      </nav>
      <div className="quote-main">
        <select className="section-pick" aria-label="Quote section" value={picked} onChange={(e) => (e.target.value === "new" ? setNaming("new") : pick(e.target.value))}>
          {places.map((s) => <option key={s.id} value={s.id}>{s.emoji} {s.name} ({within(s.id).length})</option>)}<option value="new">+ New section</option></select>
        <Search value={query} onChange={setQuery} label="Search quotes or sources" />
        {naming && <SectionForm key={naming === "new" ? "new" : naming.id} ath={ath} section={naming === "new" ? null : naming} onDone={(id) => { setNaming(null); if (id) pick(id); }} />}
        {current && !naming && <div className="section-head"><strong>{current.emoji} {current.name}</strong><button onClick={() => setNaming(current)}>Edit section</button></div>}
        <section className="panel quote-list" aria-label="Quotes">
          {!ordered.length && <p className="muted">{query.trim() ? "Nothing matches those words." : picked === "all" ? "No quotes yet. Press + Add, or tell Nexus “save this quote”." : "No quotes in here yet."}</p>}
          <ul>{ordered.slice(0, shown).map((e) => <li key={e.id} data-linked={e === linked || undefined}>
            {editing === e.id ? <QuoteForm ath={ath} quote={e} onDone={() => setEditing(null)} /> : <>
              <div><blockquote>“{e.text}”</blockquote><small>{[creditOf(e, ath.sources), ath.sections.find((s) => s.id === e.section)?.name].filter(Boolean).join(" · ")}</small></div>
              <button aria-label={`Edit “${e.text.slice(0, 40)}”`} onClick={() => setEditing(e.id)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 20L5 15L16 4L20 8L9 19ZM14 6L18 10" /></svg></button>
              <Star on={e.favourite} onClick={() => void ath.run(() => saveEntry(db, { ...e, favourite: !e.favourite }, e.id))} /></>}
          </li>)}</ul>
          {ordered.length > shown && <button onClick={() => setShown(shown + 80)}>Show more</button>}
        </section>
      </div>
    </div>
  </>;
}

const Star = ({ on, onClick }: { on: boolean; onClick: () => void }) =>
  <button type="button" className="star" aria-pressed={on} aria-label="Favourite" onClick={onClick}>{on ? "★" : "☆"}</button>;

function QuoteForm({ ath, quote, onDone }: { ath: Ath; quote: Entry; onDone: () => void }) {
  const [q, setQ] = useState(quote);
  const source = ath.sources.find((s) => s.id === q.source);
  return <form className="quote-form" onSubmit={(e) => { e.preventDefault(); void ath.run(() => saveEntry(db, q, quote.id)).then((ok) => ok && onDone()); }}>
    <h2>Edit quote</h2>
    <label>Quote<textarea autoFocus rows={3} maxLength={MAX_ENTRY_TEXT} value={q.text} onChange={(e) => setQ({ ...q, text: e.target.value })} /></label>
    <div className="pair"><label>Who said it<input maxLength={MAX_CREDIT} placeholder={source?.author} value={q.credit} onChange={(e) => setQ({ ...q, credit: e.target.value })} /></label>
      <label>From<SourceSelect ath={ath} value={q.source} onChange={(id) => setQ({ ...q, source: id, chapter: null })} /></label></div>
    {source?.type === "book" && <label>Chapter<input type="number" min={1} max={999} value={q.chapter ?? ""} onChange={(e) => setQ({ ...q, chapter: Number(e.target.value) > 0 ? Math.min(999, Math.floor(Number(e.target.value))) : null })} /></label>}
    <label>Section<span className="with-star"><SectionSelect ath={ath} value={q.section ?? ""} onChange={(id) => setQ({ ...q, section: id || null })} /><Star on={q.favourite} onClick={() => setQ({ ...q, favourite: !q.favourite })} /></span></label>
    <div className="acts"><button className="primary grow" disabled={!q.text.trim()}>Save changes</button><button type="button" onClick={onDone}>Cancel</button>
      <button type="button" className="danger" onClick={() => { if (window.confirm("Delete this quote?")) void ath.run(() => remove(db, "entry", quote.id)); }}>Delete</button></div>
  </form>;
}

function SectionForm({ ath, section, onDone }: { ath: Ath; section: Section | null; onDone: (id: string | null) => void }) {
  const [name, setName] = useState(section?.name ?? "");
  const [emoji, setEmoji] = useState(section?.emoji ?? "");
  return <form className="panel inline-form" aria-label={section ? "Edit section" : "New section"} onSubmit={(e) => {
    e.preventDefault();
    let id: string | null = null;
    if (name.trim()) void ath.run(async () => { id = await saveSection(db, { name, emoji }, section?.id); }).then((ok) => ok && onDone(id));
  }}>
    <input className="emoji" aria-label="Emoji" placeholder="🌙" maxLength={16} value={emoji} onChange={(e) => setEmoji(e.target.value)} />
    <input autoFocus aria-label="Section name" placeholder="Section name" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
    <button className="primary" disabled={!name.trim()}>Save</button><button type="button" onClick={() => onDone(null)}>Cancel</button>
    {section && <button type="button" className="danger" onClick={() => { if (window.confirm(`Delete the section ${section.name}? Its quotes are kept.`)) void ath.run(() => remove(db, "section", section.id)).then((ok) => ok && onDone("all")); }}>Delete</button>}
  </form>;
}
