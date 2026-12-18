import { MappingAssistant } from "./MappingAssistant";
/**
 * Map a new paper, built to the ChatGPT design Dan sent (Entelechy-v1-Mapping).
 * A grid of question parts; topic words turn into spec codes from suggestions.
 * Keys: ↑↓ choose a suggestion, Tab or Enter accept and go to the next gap,
 * Ctrl+S saves. A new paper's draft is kept on this device until it is saved.
 */
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  acceptTopic, codesIn, isBlank, looksLikeLine, partsOf, rowFromLine, rowLabel, rowProblem, splitLabel, topicsText, typingWords, type MapRow,
} from "../../../shared/src/academy/mapping";
import type { PaperView } from "../../../shared/src/academy/papers";
import { searchTopics, showLabel } from "../../../shared/src/academy/search";
import { SUBJECTS, subject, type SubjectSpec } from "../../../shared/src/academy/subjects";
import type { PaperBody } from "../../../shared/src/records";
import { getMeta, setMeta } from "../db/write";
import { db } from "../state";

const DRAFT = "academy.mapDraft";
interface Draft { subject?: string; component: string; series: string; rows: MapRow[] }

let keySeq = 0;
const newKey = () => `r${Date.now().toString(36)}${keySeq++}`;
const blankRow = (): MapRow => ({ key: newKey(), q: "", part: "", marks: "", text: "", topics: [] });

export function MapPaper({ spec: startSpec, initial, onSave, onCancel, back }: {
  spec: SubjectSpec;
  initial?: PaperView | undefined;
  onSave: (body: PaperBody) => Promise<boolean>;
  onCancel?: (() => void) | undefined;
  /** A clear way out at the top of the screen (Dan could not find the Cancel link). */
  back?: { label: string; onClick: () => void } | undefined;
}) {
  const [spec, setSpec] = useState(startSpec);
  const components = Object.keys(spec.components);
  const [component, setComponent] = useState(initial?.component ?? components[0]!);
  const [series, setSeries] = useState(initial?.series ?? "");
  const [rows, setRows] = useState<MapRow[]>(() =>
    initial
      ? initial.parts.map((p) => ({ key: newKey(), ...splitLabel(p.label), marks: String(p.marks), text: topicsText(spec, p.topics), topics: [...p.topics] }))
      : [blankRow()],
  );
  const [active, setActive] = useState<string | null>(null);
  const [pick, setPick] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [savedDraft, setSavedDraft] = useState<Draft | null>(null);
  const [draftError, setDraftError] = useState(false);
  const [ready, setReady] = useState(!!initial);
  const fields = useRef(new Map<string, HTMLInputElement | null>());
  /** Focuses a field now if it exists (so fast typing lands in it), else once it renders. */
  const focusField = (key: string, field: "q" | "text") => {
    const go = () => {
      const el = fields.current.get(`${key}.${field}`);
      el?.focus();
      if (el && field === "text") el.setSelectionRange(el.value.length, el.value.length);
      return !!el;
    };
    if (!go()) setTimeout(go, 0);
  };

  // A new paper's draft lives on this device until saved.
  useEffect(() => {
    if (initial) return;
    void getMeta<Draft>(db, DRAFT).then((d) => {
      if (d?.rows?.length) {
        const s = (d.subject && subject(d.subject)) || startSpec;
        setSpec(s);
        setComponent(s.components[d.component] ? d.component : Object.keys(s.components)[0]!);
        setSeries(d.series);
        setRows(d.rows);
      }
      setReady(true);
    });
  }, []);
  useEffect(() => {
    if (initial || !ready) return;
    let current = true;
    const draft = { subject: spec.id, component, series, rows };
    setDraftError(false);
    void setMeta(db, DRAFT, draft).then(() => {
      if (current) setSavedDraft(draft);
    }, () => { if (current) setDraftError(true); });
    return () => { current = false; };
  }, [spec, component, series, rows, ready]);
  // Start where the typing starts.
  useEffect(() => {
    if (ready && !initial && rows.length === 1 && isBlank(rows[0]!)) focusField(rows[0]!.key, "q");
  }, [ready]);

  const live = rows.filter((r) => !isBlank(r));
  const mapped = live.filter((r) => r.topics.length && !rowProblem(spec, component, r, rows));
  const saving = !initial && (savedDraft?.rows !== rows || savedDraft.series !== series ||
    savedDraft.component !== component || savedDraft.subject !== spec.id);
  const unmapped = live.filter((r) => !mapped.includes(r));
  const marks = live.reduce((s, r) => s + (Number(r.marks) || 0), 0);
  const paperMarks = spec.components[component]?.marks;

  const update = (key: string, change: Partial<MapRow>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...change } : r)));

  const activeRow = rows.find((r) => r.key === active);
  const words = activeRow ? typingWords(activeRow.text) : "";
  const suggestions = activeRow && words && !activeRow.topics.length ? searchTopics(spec, component, words, 5) : [];

  /** The next row that still needs something, after `from`; a new row if none. */
  const nextGap = (from: string, list = rows) => {
    const i = list.findIndex((r) => r.key === from);
    const after = [...list.slice(i + 1), ...list.slice(0, i)].find((r) => !isBlank(r) && (!r.topics.length || rowProblem(spec, component, r, list)));
    if (after) return focusField(after.key, after.topics.length ? "q" : "text");
    const last = list[list.length - 1];
    if (last && isBlank(last)) return focusField(last.key, "q");
    const fresh = blankRow();
    flushSync(() => setRows([...list, fresh])); // render it now, so the next key lands in it
    focusField(fresh.key, "q");
  };

  const accept = (row: MapRow, code: string) => {
    const done = { ...row, ...acceptTopic(spec, component, row.text, code) };
    const list = rows.map((r) => (r.key === row.key ? done : r));
    setRows(list);
    setPick(0);
    nextGap(row.key, list);
  };

  /** Typing a whole row into any empty-ish row fills its fields. */
  const typed = (row: MapRow, field: keyof MapRow, value: string) => {
    if (looksLikeLine(value) && (field === "q" || (field === "text" && !row.q))) {
      const filled = rowFromLine(spec, component, value, rows.filter((r) => r.key !== row.key));
      update(row.key, filled);
      focusField(row.key, "text");
      return;
    }
    if (field === "text") {
      const codes = codesIn(spec, component, value);
      update(row.key, { text: value, topics: codes ?? [] });
    } else update(row.key, { [field]: value });
    setPick(0);
  };

  const save = async () => {
    const parts = partsOf(spec, component, rows);
    if (!series.trim()) {
      setMessage("Add the series, for example June 2023.");
      fields.current.get("series")?.focus();
      return;
    }
    if (!parts) {
      const first = unmapped[0];
      setMessage(first
        ? `${initial ? "" : "Draft saved on this device. "}Map ${unmapped.length} more part${unmapped.length === 1 ? "" : "s"} to save the paper.`
        : "Add at least one part.");
      if (first) focusField(first.key, first.topics.length ? "q" : "text");
      return;
    }
    if (await onSave({ subject: spec.id, component, series: series.trim(), parts }) && !initial) await setMeta(db, DRAFT, null);
  };

  const onKeys = (e: React.KeyboardEvent, row: MapRow, field: "q" | "part" | "marks" | "text") => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
      e.preventDefault();
      void save();
      return;
    }
    const open = field === "text" && row.key === active && suggestions.length > 0;
    if (open && e.key === "ArrowDown") { e.preventDefault(); setPick((pick + 1) % suggestions.length); }
    else if (open && e.key === "ArrowUp") { e.preventDefault(); setPick((pick - 1 + suggestions.length) % suggestions.length); }
    else if (open && (e.key === "Tab" || e.key === "Enter") && !e.shiftKey) { e.preventDefault(); accept(row, suggestions[Math.min(pick, suggestions.length - 1)]!.code); }
    else if (e.key === "Enter" && field === "q" && looksLikeLine(row.q, true)) {
      e.preventDefault();
      const filled = rowFromLine(spec, component, row.q, rows.filter((r) => r.key !== row.key));
      const list = rows.map((r) => (r.key === row.key ? { ...r, ...filled } : r));
      setRows(list);
      if (filled.topics.length) nextGap(row.key, list);
      else focusField(row.key, "text");
    } else if (e.key === "Enter") { e.preventDefault(); nextGap(row.key); }
  };

  if (!ready) return null;

  return (
    <div className="mapping">
      {back && <button className="link back-link" onClick={back.onClick}>← {back.label}</button>}
      <section className="strip map-strip" aria-label="Paper being mapped">
        <div>
          <div className="cap cyan">{initial ? "Correct the mapping" : "Map a new paper"}</div>
          <div className="map-title">
            <select aria-label="Subject" value={spec.id} disabled={!!initial} onChange={(e) => {
              const s = subject(e.target.value)!;
              setSpec(s);
              setComponent(Object.keys(s.components)[0]!);
            }}>
              {SUBJECTS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <span aria-hidden="true">·</span>
            <select aria-label="Component" value={component} disabled={!!initial} onChange={(e) => setComponent(e.target.value)}>
              {components.map((c) => <option key={c} value={c}>{spec.components[c]!.name}</option>)}
            </select>
          </div>
        </div>
        <div className="row map-meta">
          <input ref={(el) => { fields.current.set("series", el); }} aria-label="Series" placeholder="June 2023" value={series} maxLength={60}
            onChange={(e) => setSeries(e.target.value)} />
          <span className="mono">{marks ? `${marks}${paperMarks ? ` of ${paperMarks}` : ""} marks` : paperMarks ? `${paperMarks} marks on this paper` : ""}</span>
        </div>
      </section>

      {!initial && <MappingAssistant key={spec.id+":"+component} subject={spec.id} component={component}
        rows={rows} apply={draft=>{setActive(null);setPick(0);setRows(draft.map(r=>({...r,key:newKey()})));}}/>}
      <div className="academy-grid">
        <section className="panel" aria-labelledby="parts-title">
          <div className="panel-head">
            <h2 id="parts-title">Question parts</h2>
            <span className="muted small wide-only">Type a full row or edit one field at a time</span>
            <span className="cyan mono phone-only">{marks} marks</span>
          </div>
          {!initial && mapped.length === 0 && (
            <div className="explain" data-testid="explain">
              <p><strong>Mapping</strong> tells Entelechy which topic each question tests, so your marks can show your weakest topics.
                You do it <strong>once per paper</strong>; after that you only type your marks, and a re-sit reuses it.</p>
              <p>Start with the first question: type <span className="code">1a 3 surds</span> (question, marks, topic words) in the first row and press Enter to accept the suggested topic.</p>
            </div>
          )}
          <div className="map-grid" role="table" aria-label="Question parts">
            <div className="map-row head" role="row">
              <span role="columnheader">Q</span><span role="columnheader">Part</span><span role="columnheader">Marks</span>
              <span role="columnheader">Topic keywords</span><span role="columnheader" className="wide-only">Spec code</span><span />
            </div>
            {rows.map((r) => {
              const problem = isBlank(r) ? null : rowProblem(spec, component, r, rows);
              const name = showLabel(rowLabel(r)) || "new part";
              return (
                <div key={r.key} role="row" className={`map-row${r.key === active ? " active" : ""}${problem ? " invalid" : ""}`} title={problem ?? undefined}>
                  <input aria-label={`Question for ${name}`} ref={(el) => { fields.current.set(`${r.key}.q`, el); }} value={r.q} inputMode="text" autoComplete="off"
                    onFocus={() => setActive(r.key)} onChange={(e) => typed(r, "q", e.target.value)} onKeyDown={(e) => onKeys(e, r, "q")} />
                  <input aria-label={`Part letter for ${name}`} value={r.part} autoComplete="off" maxLength={6}
                    onFocus={() => setActive(r.key)} onChange={(e) => typed(r, "part", e.target.value.toLowerCase())} onKeyDown={(e) => onKeys(e, r, "part")} />
                  <input aria-label={`Marks for ${name}`} value={r.marks} inputMode="numeric" autoComplete="off" maxLength={2}
                    onFocus={() => setActive(r.key)} onChange={(e) => typed(r, "marks", e.target.value)} onKeyDown={(e) => onKeys(e, r, "marks")} />
                  <div className="kw">
                    <span className="touch-topic">{r.topics.length ? r.topics.join(" + ") + " · " + r.text : "Topic keywords"}</span>
                    <input aria-label={`Topic for ${name}`} ref={(el) => { fields.current.set(`${r.key}.text`, el); }} value={r.text} autoComplete="off" spellCheck={false}
                      className={r.topics.length ? "mapped" : ""}
                      role="combobox" aria-expanded={r.key === active && suggestions.length > 0} aria-controls={`sugg-${r.key}`}
                      onFocus={() => setActive(r.key)} onChange={(e) => typed(r, "text", e.target.value)} onKeyDown={(e) => onKeys(e, r, "text")} />
                    {r.key === active && suggestions.length > 0 && (
                      <ul className="suggestions" id={`sugg-${r.key}`} role="listbox" aria-label="Matching topics">
                        {suggestions.map((s, i) => (
                          <li key={s.code} role="option" aria-selected={i === pick} onMouseDown={(e) => { e.preventDefault(); accept(r, s.code); }}>
                            <span className="code">{s.code}</span> <span className="name">{s.title}</span>
                            {i === pick && <kbd>Tab</kbd>}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <span className="code wide-only">{r.topics.length ? r.topics.join("+") : "—"}</span>
                  <button className="remove" aria-label={`Remove ${name}`} title="Remove this part" onClick={() => setRows(rows.length > 1 ? rows.filter((x) => x !== r) : [blankRow()])}>×</button>
                </div>
              );
            })}
          </div>
          <div className="row spread map-actions" style={{ marginTop: 16 }}>
            <button onClick={() => { const f = blankRow(); setRows([...rows, f]); focusField(f.key, "q"); }}>＋ Add part</button>
            <button className="touch-save primary" onClick={() => void save()}>Save mapping</button>
            <span className="muted small"><span className="wide-only">Example </span><span className="code">2 5 integration by parts</span></span>
          </div>
        </section>

        <aside>
          <section className="panel" aria-labelledby="progress-title">
            <div className="panel-head"><h2 id="progress-title">Mapping progress</h2></div>
            <div className="row spread">
              {live.length
                ? <span><span className="holo small-holo" data-testid="mapped-count">{saving ? "…" : mapped.length}</span><span className="mono"> / {live.length} parts mapped</span></span>
                : <span className="muted">No parts yet</span>}
              <span className="mono wide-only">{marks}{paperMarks ? ` / ${paperMarks}` : ""} marks</span>
            </div>
            <div className="bar"><i style={{ width: `${live.length ? (100 * mapped.length) / live.length : 0}%` }} /></div>
            <p className="muted small wide-only">Map every part before entering scores.</p>
          </section>

          <section className="panel" aria-labelledby="unmapped-title">
            <div className="panel-head"><h2 id="unmapped-title">Still unmapped</h2>{unmapped.length > 0 && <span className="gold mono">{unmapped.length} left</span>}</div>
            {unmapped.length === 0 && <p className="muted small">{live.length ? "Every part has a topic." : "Parts without a topic will be listed here."}</p>}
            <ul className="unmapped">
              {unmapped.map((r) => (
                <li key={r.key}>
                  <button className="topic" onClick={() => focusField(r.key, r.topics.length ? "q" : "text")}>
                    <span className="gold mono">Q{showLabel(rowLabel(r)) || "?"}</span>
                    <span className="name wide-only">{rowProblem(spec, component, r, rows) ?? `${r.marks || "?"} marks · choose topic`}</span>
                    <span className="cyan wide-only">→</span>
                  </button>
                </li>
              ))}
            </ul>
            <button className="primary full" onClick={() => void save()}>Save mapping</button>
            <p className="muted small" role="status">{draftError ? "Draft not saved. Keep this page open and try saving again." : saving ? "Saving draft…" : message ?? (live.length ? `Draft · ${marks} marks allocated` : "Saves once every part has a topic.")}</p>
            {onCancel && <button className="link" onClick={onCancel}>Cancel</button>}
          </section>

          <section className="panel wide-only" aria-labelledby="keys-title">
            <div className="panel-head"><h2 id="keys-title">Keyboard</h2></div>
            <dl className="keys-list">
              <dt>Choose a suggestion</dt><dd><kbd>↑ ↓</kbd></dd>
              <dt>Accept and advance</dt><dd><kbd>Tab</kbd></dd>
              <dt>Next unmapped part</dt><dd><kbd>Enter</kbd></dd>
              <dt>Save mapping</dt><dd><kbd>Ctrl + S</kbd></dd>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
