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
import type { SubjectSpec } from "../../../shared/src/academy/subjects";
import type { PaperBody } from "../../../shared/src/records";
import { getMeta, setMeta } from "../db/write";
import { db } from "../state";

const DRAFT = "academy.mapDraft";
interface Draft { component: string; series: string; rows: MapRow[] }

let keySeq = 0;
const newKey = () => `r${Date.now().toString(36)}${keySeq++}`;
const blankRow = (): MapRow => ({ key: newKey(), q: "", part: "", marks: "", text: "", topics: [] });

export function MapPaper({ spec, initial, onSave, onCancel }: {
  spec: SubjectSpec;
  initial?: PaperView | undefined;
  onSave: (body: PaperBody) => Promise<boolean>;
  onCancel?: (() => void) | undefined;
}) {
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
        setComponent(d.component);
        setSeries(d.series);
        setRows(d.rows);
      }
      setReady(true);
    });
  }, []);
  useEffect(() => {
    if (initial || !ready) return;
    void setMeta(db, DRAFT, { component, series, rows } satisfies Draft);
  }, [component, series, rows, ready]);

  const live = rows.filter((r) => !isBlank(r));
  const mapped = live.filter((r) => r.topics.length && !rowProblem(spec, component, r, rows));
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
      update(row.key, { text: value, topics: codes && /^[A-Za-z]\d/.test(value.trim()) ? codes : [] });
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
      <section className="strip map-strip" aria-label="Paper being mapped">
        <div>
          <div className="cap cyan">{initial ? "Correct the mapping" : "Map a new paper"}</div>
          <div className="map-title">
            {spec.name} ·{" "}
            <select aria-label="Component" value={component} disabled={!!initial} onChange={(e) => setComponent(e.target.value)}>
              {components.map((c) => <option key={c} value={c}>{spec.components[c]!.name}</option>)}
            </select>
          </div>
        </div>
        <div className="row map-meta">
          <input ref={(el) => { fields.current.set("series", el); }} aria-label="Series" placeholder="June 2023" value={series} maxLength={60}
            onChange={(e) => setSeries(e.target.value)} />
          <span className="mono">/ {marks}{paperMarks ? ` of ${paperMarks}` : ""} marks</span>
        </div>
      </section>

      <div className="academy-grid">
        <section className="panel" aria-labelledby="parts-title">
          <div className="panel-head">
            <h2 id="parts-title">Question parts</h2>
            <span className="muted small wide-only">Type a full row or edit one field at a time</span>
            <span className="cyan mono phone-only">{marks} marks</span>
          </div>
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
                  <button className="remove" aria-label={`Remove ${name}`} onClick={() => setRows(rows.length > 1 ? rows.filter((x) => x !== r) : [blankRow()])}>×</button>
                </div>
              );
            })}
          </div>
          <div className="row spread" style={{ marginTop: 16 }}>
            <button onClick={() => { const f = blankRow(); setRows([...rows, f]); focusField(f.key, "q"); }}>＋ Add part</button>
            <span className="muted small"><span className="wide-only">Example </span><span className="code">2 5 integration by parts</span></span>
          </div>
        </section>

        <aside>
          <section className="panel" aria-labelledby="progress-title">
            <div className="panel-head"><h2 id="progress-title">Mapping progress</h2></div>
            <div className="row spread">
              <span><span className="holo small-holo" data-testid="mapped-count">{mapped.length}</span><span className="mono"> / {live.length} parts</span></span>
              <span className="mono wide-only">{marks}{paperMarks ? ` / ${paperMarks}` : ""} marks</span>
            </div>
            <div className="bar"><i style={{ width: `${live.length ? (100 * mapped.length) / live.length : 0}%` }} /></div>
            <p className="muted small wide-only">Map every part before entering scores.</p>
          </section>

          <section className="panel" aria-labelledby="unmapped-title">
            <div className="panel-head"><h2 id="unmapped-title">Still unmapped</h2><span className="gold mono">{unmapped.length} left</span></div>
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
            <p className="muted small" role="status">{message ?? `Draft · ${marks} marks allocated`}</p>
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
