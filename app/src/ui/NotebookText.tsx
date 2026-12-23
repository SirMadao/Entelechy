/** A page's text: the editor itself, its buttons, the pages offered for a link, and a picture opened large (D-088). */
import type { EditorView } from "@codemirror/view";
import { useEffect, useRef, useState } from "react";
import { linkable, pageNamed, searchPages, type Page } from "../../../shared/src/notebook";
import { PICTURE_SIZES, pictureMark, type PictureSize } from "../../../shared/src/pictures";
import type { Skill } from "../../../shared/src/skills";
import { findPicture } from "../db/pictures";
import { addPictures, chooseLink, openEditor, pictureAt, redrawLinks, startLink, takeIn, turnInto, wrap, type Host, type LinkMenu } from "./notebookEditor";
import { hrefs, useBlobUrl } from "./SkillsParts";

interface Props { book: Skill; pages: readonly Page[]; id: string; section: string | null; text: string; /** Goes up when `text` came from another device, not from typing here. */ taken: number; autoFocus: boolean; onChange: (text: string) => void; onLeave: () => void }

export default function PageText(props: Props) {
  const { book, pages, id, section, taken } = props;
  const box = useRef<HTMLDivElement>(null), files = useRef<HTMLInputElement>(null), editor = useRef<EditorView>(null);
  const [menu, setMenu] = useState<LinkMenu | null>(null);
  const [picked, setPicked] = useState(0);
  const [problem, setProblem] = useState("");
  const [picture, setPicture] = useState<number | null>(null);

  /** The pages offered for a link, best first. The last makes a new page, if none has that name. */
  const offer = (typed: string) => {
    const { pages, id } = now.current.props, name = linkable(typed);
    const makes = name && !pageNamed(pages, name) ? name : null;
    return { makes, choices: [...searchPages(pages.filter((p) => p.id !== id && p.title), typed).slice(0, 6).map((p) => p.title), ...(makes ? [makes] : [])] };
  };
  const now = useRef({ props, menu, picked });
  now.current = { props, menu, picked };
  const { makes, choices } = menu ? offer(menu.typed) : { makes: null, choices: [] };
  const at = Math.min(picked, choices.length - 1);
  /** Escape puts the list away until the next link. */
  const away = useRef(false);

  const [host] = useState<Host>(() => ({
    link: (name) => {
      const p = now.current.props, to = pageNamed(p.pages, name);
      return to ? { href: hrefs.page(p.book, to.id), missing: false } : { href: hrefs.newPage(p.book, `&title=${encodeURIComponent(name)}${p.section ? `&section=${p.section}` : ""}`), missing: true };
    },
    changed: (next) => { setProblem(""); now.current.props.onChange(next); },
    left: () => now.current.props.onLeave(),
    menu: (next) => {
      if (!next) away.current = false;
      if (next?.typed !== now.current.menu?.typed) setPicked(0);
      setMenu(away.current ? null : next);
    },
    // Read from the text, not the list on screen, which can be a letter behind a fast typist.
    menuKey: (key, typed) => {
      const { menu, picked } = now.current, { choices } = offer(typed);
      const at = menu?.typed === typed ? Math.min(picked, choices.length - 1) : 0;
      if (away.current) return false;
      if (key === "Escape") { away.current = true; setMenu(null); return true; }
      if (!choices.length || (key === "Enter" && !typed.trim() && at === 0)) return false;
      if (key === "Enter") chooseLink(editor.current!, choices[at]!);
      else setPicked((at + (key === "ArrowDown" ? 1 : choices.length - 1)) % choices.length);
      return true;
    },
    openPicture: setPicture,
    problem: setProblem,
  }));

  useEffect(() => {
    const view = openEditor(box.current!, now.current.props.text, host);
    editor.current = view;
    if (now.current.props.autoFocus) view.focus();
    return () => { editor.current = null; view.destroy(); };
  }, [host]);
  useEffect(() => { if (editor.current) takeIn(editor.current, now.current.props.text); }, [taken]);
  useEffect(() => { if (editor.current) redrawLinks(editor.current); }, [pages, section, book]);

  const act = (fn: (view: EditorView) => void) => () => fn(editor.current!);
  const add = (list: FileList | null) => { if (list?.length) void addPictures(editor.current!, [...list], host); };
  return <div className="nb-text">
    <div className="nb-tools" role="group" aria-label="Add to the page" onMouseDown={(e) => e.preventDefault()}>
      <button onClick={act(startLink)}>Link a page</button><button onClick={() => files.current?.click()}>Picture</button><button onClick={act((v) => turnInto(v, "heading"))}>Heading</button><button onClick={act((v) => wrap(v, "**"))}>Bold</button>
      <button onClick={act((v) => turnInto(v, "bullet"))}>List</button><button onClick={act((v) => turnInto(v, "tick"))}>Tick box</button><button onClick={act((v) => turnInto(v, "quote"))}>Highlight</button></div>
    <input ref={files} hidden type="file" multiple accept="image/*" aria-label="Pictures to add" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
    {problem && <p className="error" role="alert">{problem}</p>}
    <div ref={box} />
    {menu && <div className="nb-choices" role="group" aria-label="Link to" style={{ top: `calc(${menu.top}px + ${box.current?.offsetTop ?? 0}px)`, left: `min(${menu.left}px, max(0px, 100% - 340px))` }} onMouseDown={(e) => e.preventDefault()}>
      <span>{choices.length ? "Link to" : "Type a page’s name"}</span>
      {choices.map((title, i) => <button key={title} aria-current={i === at || undefined} onClick={() => chooseLink(editor.current!, title)}>{title === makes ? `New page “${title}”` : title}</button>)}</div>}
    {picture !== null && editor.current && <PictureDialog view={editor.current} at={picture} onClose={() => setPicture(null)} />}
  </div>;
}

function PictureDialog({ view, at, onClose }: { view: EditorView; at: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [shown] = useState(() => pictureAt(view.state, at));
  const [size, setSize] = useState<PictureSize>(shown?.size ?? "large");
  const [blob, setBlob] = useState<Blob>();
  const url = useBlobUrl(blob);
  useEffect(() => { ref.current?.showModal(); if (shown) void findPicture(shown.id).then((b) => setBlob(b ?? undefined)); }, [shown]);
  /** Changes this picture's mark, as long as it is still where it was. */
  const change = (insert: string) => {
    const now = pictureAt(view.state, at);
    if (!now || now.id !== shown?.id) return;
    const gone = !insert && view.state.sliceDoc(now.to, now.to + 1) === "\n" && view.state.doc.lineAt(now.from).from === now.from;
    view.dispatch({ changes: { from: now.from, to: gone ? now.to + 1 : now.to, insert } });
  };
  return <dialog ref={ref} className="sk-dialog nb-photo" aria-label="Picture" onClose={onClose}>
    <div className="panel-head"><h2>Picture</h2><button aria-label="Close" onClick={() => ref.current?.close()}>✕</button></div>
    {url ? <img src={url} alt="Your picture" /> : <p className="muted">This picture hasn’t reached this device yet.</p>}
    <div className="acts"><div role="group" aria-label="Size on the page" className="acts">{PICTURE_SIZES.map((s) => <button key={s} aria-pressed={s === size} className={s === size ? "primary" : ""} onClick={() => { setSize(s); change(pictureMark(shown!.id, s)); }}>{s[0]!.toUpperCase() + s.slice(1)}</button>)}</div>
      <button className="danger" onClick={() => { change(""); ref.current?.close(); }}>Delete picture</button></div>
  </dialog>;
}
