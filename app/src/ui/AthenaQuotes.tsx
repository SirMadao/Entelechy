/**
 * Quotes: sections down the side, as Dan had them in Euly, each with a colour
 * of its own. One quote is on stage in large type and the rest are cards.
 */
import { useState } from "react";
import { chapterLabel, MAX_CREDIT, MAX_ENTRY_TEXT, searchAthena, SECTIONS, seedOf, type Entry, type Section } from "../../../shared/src/athena";
import { remove, saveEntry, saveSection } from "../db/athena";
import { db } from "../state";
import { hrefs, Search, type Ath } from "./Athena";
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
  // On stage: the quote a link asked for, else one picked by chance, until Dan shuffles.
  const [stage, setStage] = useState<{ id: string | null; roll: number }>(() => ({ id: focus, roll: Math.random() }));
  const lead = hits ? null : list.find((e) => e.id === stage.id) ?? list[Math.floor(stage.roll * list.length)] ?? null;
  const rest = list.filter((e) => e !== lead);
  const shuffle = () => { const next = rest[Math.floor(Math.random() * rest.length)]; if (next) setStage({ id: next.id, roll: 0 }); };
  const card = (e: Entry, big = false) => editing === e.id
    ? <article key={e.id} className="panel quote-card editing"><QuoteForm ath={ath} quote={e} onDone={() => setEditing(null)} /></article>
    : <QuoteCard key={e.id + big} ath={ath} quote={e} big={big} onEdit={() => setEditing(e.id)} onShuffle={big && rest.length ? shuffle : undefined} />;
  const places = [{ id: "all", emoji: "📚", name: "All quotes" }, { id: "fav", emoji: "⭐", name: "Favourites" }, ...ath.sections];
  const current = ath.sections.find((s) => s.id === picked);
  const pick = (id: string) => { setPicked(id); setEditing(null); setShown(40); };

  return <>
    <div className="quotes-page">
      <nav className="panel sections" aria-label="Quote sections">
        {places.map((s) => <button key={s.id} aria-pressed={picked === s.id} data-tint={s.id === "all" || s.id === "fav" ? undefined : tintOf(s.id)} data-empty={!within(s.id).length || undefined} onClick={() => pick(s.id)}><span aria-hidden="true">{s.emoji}</span>{s.name}<small>{within(s.id).length}</small></button>)}
        <button className="new-section" onClick={() => setNaming("new")}>+ New section</button>
      </nav>
      <div className="quote-main">
        <select className="section-pick" aria-label="Quote section" value={picked} onChange={(e) => (e.target.value === "new" ? setNaming("new") : pick(e.target.value))}>
          {places.map((s) => <option key={s.id} value={s.id}>{s.emoji} {s.name} ({within(s.id).length})</option>)}<option value="new">+ New section</option></select>
        <Search value={query} onChange={setQuery} label="Search quotes or sources" />
        {naming && <SectionForm key={naming === "new" ? "new" : naming.id} ath={ath} section={naming === "new" ? null : naming} onDone={(id) => { setNaming(null); if (id) pick(id); }} />}
        {current && !naming && <div className="section-head"><strong>{current.emoji} {current.name}</strong><button onClick={() => setNaming(current)}>Edit section</button></div>}
        <section className="quote-list" aria-label="Quotes">
          {!list.length && <div className="panel quote-none"><b aria-hidden="true">“</b><p>{query.trim() ? "Nothing matches those words." : picked === "fav" ? "Star a quote and it shows up here." : picked === "all" ? "No quotes yet. Save one here, or tell Nexus “save this quote”." : "No quotes in here yet."}</p>
            {!query.trim() && picked !== "fav" && <button className="primary" onClick={() => ath.add({ kind: "quote" })}>Save a quote</button>}</div>}
          {lead && card(lead, true)}
          {rest.length > 0 && <div className="quote-wall">{rest.slice(0, shown).map((e) => card(e))}</div>}
          {rest.length > shown && <button onClick={() => setShown(shown + 80)}>Show more</button>}
        </section>
      </div>
    </div>
  </>;
}

const Star = ({ on, onClick }: { on: boolean; onClick: () => void }) =>
  <button type="button" className="star" aria-pressed={on} aria-label="Favourite" title={on ? "Remove from favourites" : "Add to favourites"} onClick={onClick}>{on ? "★" : "☆"}</button>;

const TINTS = 6;
/** Each section keeps one colour. The built-in ones are spread out so that neighbours differ. */
const tintOf = (id: string | null) => { const i = SECTIONS.findIndex((s) => s.id === id); return id === null ? 0 : (i >= 0 ? i : seedOf(id)) % TINTS; };

function QuoteCard({ ath, quote: e, big, onEdit, onShuffle }: { ath: Ath; quote: Entry; big: boolean; onEdit: () => void; onShuffle?: (() => void) | undefined }) {
  const source = ath.sources.find((s) => s.id === e.source);
  const from = [source?.title, chapterLabel(e.chapter)].filter(Boolean).join(" · ");
  const save = (part: Partial<Entry>) => void ath.run(() => saveEntry(db, { ...e, ...part }, e.id));
  const long = e.text.length > (big ? 420 : 260);
  return <article className={`panel quote-card${big ? " on-stage" : ""}`} data-tint={tintOf(e.section)} data-long={long || undefined}>
    {big && <svg className="stage-rings" viewBox="0 0 200 200" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="100" cy="100" r="98" /><circle cx="100" cy="100" r="88" strokeWidth="6" strokeDasharray="1 5.9" /><circle cx="100" cy="100" r="70" strokeDasharray="60 14 8 14" strokeWidth="2" /><circle cx="100" cy="100" r="52" /><circle cx="100" cy="100" r="34" strokeDasharray="3 5" /></svg>}
    <b className="mark" aria-hidden="true">“</b>
    <h3>{e.credit || source?.author || "Unknown author"}</h3>
    <blockquote>{e.text}</blockquote>
    {from && <p className="quote-from">{source && !source.deleted ? <a href={hrefs.book(source.id)}>{from}</a> : from}</p>}
    <div className="quote-acts">
      <label className="section-chip"><span className="sr-only">Section</span><SectionSelect ath={ath} value={e.section ?? ""} onChange={(id) => save({ section: id || null })} /></label>
      <Star on={e.favourite} onClick={() => save({ favourite: !e.favourite })} />
      <button aria-label={`Edit “${e.text.slice(0, 40)}”`} title="Edit" onClick={onEdit}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 20L5 15L16 4L20 8L9 19ZM14 6L18 10" /></svg></button>
      <button aria-label={`Delete “${e.text.slice(0, 40)}”`} title="Delete" onClick={() => { if (window.confirm("Delete this quote?")) void ath.run(() => remove(db, "entry", e.id)); }}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 7H20M9 7V4H15V7M6 7L7 21H17L18 7M10 11V17M14 11V17" /></svg></button>
      {onShuffle && <button className="shuffle" onClick={onShuffle}>Shuffle</button>}
    </div>
  </article>;
}

function QuoteForm({ ath, quote, onDone }: { ath: Ath; quote: Entry; onDone: () => void }) {
  const [q, setQ] = useState(quote);
  const source = ath.sources.find((s) => s.id === q.source);
  return <form className="quote-form" onSubmit={(e) => { e.preventDefault(); void ath.run(() => saveEntry(db, q, quote.id)).then((ok) => ok && onDone()); }}>
    <h2>Edit quote</h2>
    <label>Quote<textarea autoFocus rows={3} maxLength={MAX_ENTRY_TEXT} value={q.text} onChange={(e) => setQ({ ...q, text: e.target.value })} /></label>
    <div className="pair"><label>Who said it<input maxLength={MAX_CREDIT} placeholder={source?.author} value={q.credit} onChange={(e) => setQ({ ...q, credit: e.target.value })} /></label>
      <label>Book or article<SourceSelect ath={ath} value={q.source} onChange={(id) => setQ({ ...q, source: id, chapter: null })} /></label></div>
    {source?.type === "book" && <label>Chapter<input type="number" min={1} max={999} value={q.chapter ?? ""} onChange={(e) => setQ({ ...q, chapter: Number(e.target.value) > 0 ? Math.min(999, Math.floor(Number(e.target.value))) : null })} /></label>}
    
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
