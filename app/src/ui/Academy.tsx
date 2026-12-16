/**
 * Academy: past papers, built to the V1 design (D-049, design/v1/).
 *
 * A new paper is mapped once by typing lines such as "2 5 integration by
 * parts" (R9, Dan's preference); a re-sit reuses the mapping (D-027). Marks go
 * in part by part (Enter for the next part, Shift+Enter for the previous).
 * Weakest topics use the approved ranking across every paper (D-041).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { attemptTotal, marksFor, paperName, rankingInputs, type AttemptView, type PaperView } from "../../../shared/src/academy/papers";
import { explain, rank, type TopicRow } from "../../../shared/src/academy/ranking";
import { parseLine, resolveLine, searchTopics, showLabel, type PartDraft } from "../../../shared/src/academy/search";
import { SUBJECTS, subject, topicOnComponent, topicTitle, type SubjectSpec } from "../../../shared/src/academy/subjects";
import { dayKey } from "../../../shared/src/day";
import type { PaperBody, SatCondition } from "../../../shared/src/records";
import { createAttempt, createPaper, deleteAttempt, deletePaper, editPaper, loadAcademy, saveMarks, type AcademyData } from "../db/academy";
import { getMeta, setMeta } from "../db/write";
import { db, sync } from "../state";

const SELECTED = "academy.paperId";
const NEW = "new";
const CONDITIONS: { value: SatCondition; label: string }[] = [
  { value: "timed", label: "Timed" },
  { value: "untimed", label: "Untimed" },
  { value: "help", label: "With help" },
];

const titleOf = (spec: SubjectSpec | undefined, code: string) => (spec && topicTitle(spec, code)) ?? code;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const sittingName = (a: AttemptView) =>
  `${a.satOn ? new Date(`${a.satOn}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Date unknown"} · ${CONDITIONS.find((c) => c.value === a.condition)?.label.toLowerCase()}`;

export function Academy() {
  const [data, setData] = useState<AcademyData>({ papers: [], attempts: [] });
  const [selected, setSelected] = useState<string | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [mode, setMode] = useState<"marks" | "map" | "edit" | "sit">("marks");
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => setData(await loadAcademy(db)), []);
  useEffect(() => {
    void (async () => {
      const [d, sel] = await Promise.all([loadAcademy(db), getMeta<string>(db, SELECTED)]);
      setData(d);
      const live = d.papers.filter((p) => !p.deleted);
      const pick = live.find((p) => p.id === sel)?.id ?? live[live.length - 1]?.id ?? null;
      setSelected(pick);
      if (!pick) setMode("map");
      setLoaded(true);
    })();
  }, []);
  useEffect(() => sync.subscribe((s) => s.state === "idle" && void refresh()), [refresh]);

  const papers = data.papers.filter((p) => !p.deleted);
  const paper = papers.find((p) => p.id === selected) ?? null;
  const sittings = paper ? data.attempts.filter((a) => a.paperId === paper.id && !a.deleted) : [];
  const attempt = sittings.find((a) => a.id === attemptId) ?? sittings[sittings.length - 1] ?? null;
  const spec = paper ? subject(paper.subject) : SUBJECTS[0];

  const choose = (id: string) => {
    if (id === NEW) {
      setMode("map");
      return;
    }
    setSelected(id);
    setAttemptId(null);
    setMode("marks");
    void setMeta(db, SELECTED, id);
  };

  /** Runs a change, then reloads and syncs. */
  const act = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      await refresh();
      sync.soon();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return false;
    }
  };

  const ranking = useMemo(() => {
    if (!spec) return null;
    const inputs = rankingInputs(spec.id, data.papers, data.attempts);
    return rank(spec, inputs.papers, inputs.attempts, dayKey(Date.now()));
  }, [data, spec]);

  if (!loaded) return null;

  const total = paper && attempt ? attemptTotal(paper, attempt) : null;
  const showMarks = paper && mode === "marks";

  return (
    <div className="academy">
      <section className="strip" aria-label="Past paper">
        <h2>Past paper</h2>
        <select aria-label="Paper" value={mode === "map" ? NEW : (paper?.id ?? NEW)} onChange={(e) => choose(e.target.value)}>
          {papers.map((p) => <option key={p.id} value={p.id}>{paperName(p)}</option>)}
          <option value={NEW}>+ Map a new paper</option>
        </select>
        {paper && mode !== "map" && sittings.length > 1 && (
          <select aria-label="Sitting" value={attempt?.id} onChange={(e) => setAttemptId(e.target.value)}>
            {sittings.map((a) => <option key={a.id} value={a.id}>{sittingName(a)}</option>)}
          </select>
        )}
        {paper && mode !== "map" && sittings.length === 1 && attempt && <span className="muted">{sittingName(attempt)}</span>}
        {total && mode === "marks" && (
          <span className="cap cyan end" data-testid="parts-marked">{total.entered} / {paper!.parts.length} parts marked</span>
        )}
      </section>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="academy-grid">
        <div>
          {mode === "map" && spec && (
            <MapPaper
              spec={spec}
              onCancel={papers.length ? () => setMode("marks") : undefined}
              onSave={async (body) => {
                let id = "";
                const ok = await act(async () => { id = await createPaper(db, body); });
                if (ok) {
                  choose(id);
                  setMode("sit");
                }
              }}
            />
          )}
          {mode === "edit" && paper && spec && (
            <MapPaper
              spec={spec}
              initial={paper}
              onCancel={() => setMode("marks")}
              onSave={async (body) => { if (await act(() => editPaper(db, paper.id, body))) setMode("marks"); }}
            />
          )}
          {paper && (mode === "sit" || (mode === "marks" && !attempt)) && (
            <SitPaper
              paper={paper}
              again={sittings.length > 0}
              onCancel={sittings.length ? () => setMode("marks") : undefined}
              onSit={async (a) => {
                let id = "";
                if (await act(async () => { id = await createAttempt(db, { paperId: paper.id, ...a }); })) {
                  setAttemptId(id);
                  setMode("marks");
                }
              }}
            />
          )}
          {showMarks && attempt && (
            <MarkEntry
              key={attempt.id}
              paper={paper}
              attempt={attempt}
              spec={spec}
              onSave={(marks) => act(() => saveMarks(db, attempt.id, marks))}
              onEditMapping={() => setMode("edit")}
              onSitAgain={() => setMode("sit")}
              onDeleteSitting={() => act(async () => { await deleteAttempt(db, attempt.id); setAttemptId(null); })}
              onDeletePaper={() => act(async () => { await deletePaper(db, paper.id); setSelected(null); setMode(papers.length > 1 ? "marks" : "map"); })}
            />
          )}
        </div>

        <aside>
          {showMarks && attempt && total && (
            <section className="panel" aria-labelledby="total-title">
              <div className="panel-head"><h2 id="total-title">Paper total</h2></div>
              <div className="total">
                <span className="holo" data-testid="paper-score">{total.scored}</span>
                <span className="mono"> / {total.available} marks{total.skipped ? ` · ${total.skipped} skipped` : ""}</span>
              </div>
              <div className="bar"><i style={{ width: pct(total.available ? total.scored / total.available : 0) }} /></div>
              <div className="row spread">
                <span className="mono">{total.available - total.scored} marks lost</span>
                <span className="display cyan big">{total.available ? pct(total.scored / total.available) : "–"}</span>
              </div>
              {total.fullyLogged && <p className="gold small" data-testid="fully-logged">Fully logged</p>}
              {total.complete && !total.fullyLogged && <p className="muted small">Complete with skipped parts. The logging award is for a whole paper.</p>}
            </section>
          )}
          {showMarks && attempt && <LostOnPaper paper={paper} attempt={attempt} spec={spec} />}
          {ranking && <Weakest ranking={ranking} hasPapers={papers.length > 0} />}
        </aside>
      </div>
    </div>
  );
}

/* ---------- Mapping a paper by typing ---------- */

function MapPaper({ spec, initial, onSave, onCancel }: {
  spec: SubjectSpec;
  initial?: PaperView;
  onSave: (body: PaperBody) => Promise<void>;
  onCancel?: (() => void) | undefined;
}) {
  const components = Object.keys(spec.components);
  const [component, setComponent] = useState(initial?.component ?? components[0]!);
  const [series, setSeries] = useState(initial?.series ?? "");
  const [parts, setParts] = useState<PartDraft[]>(initial?.parts.map((p) => ({ ...p, topics: [...p.topics] })) ?? []);
  const [line, setLine] = useState("");
  const [pick, setPick] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Suggestions for the topic words being typed (the last "+" segment).
  const parsed = parseLine(line);
  const typing = parsed.topicTexts.length ? parsed.topicTexts[parsed.topicTexts.length - 1]! : "";
  const typingCode = typing && topicOnComponent(spec, component, typing.toUpperCase());
  const suggestions = typing && !typingCode && line.split(/\s+/).length >= 3 ? searchTopics(spec, component, typing) : [];
  const bad = parts.filter((p) => !p.topics.every((t) => topicOnComponent(spec, component, t)));
  const marks = parts.reduce((s, p) => s + p.marks, 0);

  const add = (useCode?: string) => {
    let text = line;
    if (useCode) text = replaceLastTopic(line, useCode);
    const r = resolveLine(spec, component, text, parts, pick);
    if (!r.ok) {
      setProblem(r.problem);
      return;
    }
    setParts([...parts, r.part]);
    setLine("");
    setPick(0);
    setProblem(null);
  };

  return (
    <section className="panel" aria-labelledby="map-title">
      <div className="panel-head">
        <h2 id="map-title">{initial ? "Correct the mapping" : "Map a new paper"}</h2>
        <span className="mono">{parts.length} parts · {marks} marks</span>
      </div>
      <div className="row">
        <label className="field">
          <span className="cap">Paper</span>
          <select value={component} disabled={!!initial} onChange={(e) => setComponent(e.target.value)} aria-label="Component">
            {components.map((c) => <option key={c} value={c}>{spec.name} {c} · {spec.components[c]!.name}</option>)}
          </select>
        </label>
        <label className="field">
          <span className="cap">Series</span>
          <input value={series} onChange={(e) => setSeries(e.target.value)} placeholder="June 2023" aria-label="Series" maxLength={60} />
        </label>
      </div>

      <label className="field wide">
        <span className="cap">Part · marks · topic</span>
        <input
          className="line"
          value={line}
          aria-label="Add a part"
          aria-describedby="map-help"
          placeholder="2 5 integration by parts"
          autoComplete="off"
          spellCheck={false}
          role="combobox"
          aria-expanded={suggestions.length > 0}
          aria-controls="topic-suggestions"
          aria-activedescendant={suggestions.length ? `sugg-${suggestions[Math.min(pick, suggestions.length - 1)]!.code}` : undefined}
          onChange={(e) => { setLine(e.target.value); setPick(0); setProblem(null); }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" && suggestions.length) { e.preventDefault(); setPick((pick + 1) % suggestions.length); }
            else if (e.key === "ArrowUp" && suggestions.length) { e.preventDefault(); setPick((pick - 1 + suggestions.length) % suggestions.length); }
            else if (e.key === "Tab" && suggestions.length) { e.preventDefault(); setLine(replaceLastTopic(line, suggestions[Math.min(pick, suggestions.length - 1)]!.code)); setPick(0); }
            else if (e.key === "Enter") { e.preventDefault(); add(); }
          }}
        />
      </label>
      {suggestions.length > 0 && (
        <ul className="suggestions" id="topic-suggestions" role="listbox" aria-label="Matching topics">
          {suggestions.map((s, i) => (
            <li key={s.code} id={`sugg-${s.code}`} role="option" aria-selected={i === pick} onMouseDown={(e) => { e.preventDefault(); add(s.code); }}>
              <span className="code">{s.code}</span> {s.title}
            </li>
          ))}
        </ul>
      )}
      <p id="map-help" className="muted small">
        Type the part, its marks and the topic in words, then Enter. ↑↓ choose a topic, Tab fills its code. Leave the topic off for later parts of the same question. Two topics: 3b 4 h5+e6.
      </p>
      {problem && <p className="error" role="alert">{problem}</p>}

      {parts.length > 0 && (
        <table className="parts">
          <thead><tr><th>Part</th><th>Spec</th><th>Topic</th><th className="num-col">Max</th><th aria-label="Remove" /></tr></thead>
          <tbody>
            {parts.map((p) => (
              <tr key={p.label} className={bad.includes(p) ? "invalid" : undefined}>
                <td className="mono">{showLabel(p.label)}</td>
                <td className="code">{p.topics.join("+")}</td>
                <td>{p.topics.map((t) => titleOf(spec, t)).join(" + ")}</td>
                <td className="num-col">{p.marks}</td>
                <td><button className="link" aria-label={`Remove part ${showLabel(p.label)}`} onClick={() => setParts(parts.filter((x) => x !== p))}>Remove</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {bad.length > 0 && <p className="error">Some topics aren't on {component}. Remove those parts or pick another paper.</p>}

      <div className="row end-row">
        {onCancel && <button onClick={onCancel}>Cancel</button>}
        <button
          className="primary"
          disabled={saving || !parts.length || !series.trim() || bad.length > 0}
          onClick={async () => {
            setSaving(true);
            await onSave({ subject: spec.id, component, series: series.trim(), parts });
            setSaving(false);
          }}
        >
          {initial ? "Save mapping" : "Save paper"}
        </button>
      </div>
    </section>
  );
}

function replaceLastTopic(line: string, code: string): string {
  const tok = line.trim().split(/\s+/);
  const head = tok.slice(0, 2).join(" ");
  const topics = tok.slice(2).join(" ").split("+");
  topics[topics.length - 1] = code;
  return `${head} ${topics.map((t) => t.trim()).join("+")}`;
}

/* ---------- Logging a sitting ---------- */

function SitPaper({ paper, again, onSit, onCancel }: {
  paper: PaperView;
  again: boolean;
  onSit: (a: { condition: SatCondition; satOn: string | null }) => Promise<void>;
  onCancel?: (() => void) | undefined;
}) {
  const [condition, setCondition] = useState<SatCondition>("timed");
  const [date, setDate] = useState(dayKey(Date.now()));
  const [unknown, setUnknown] = useState(false);
  return (
    <section className="panel" aria-labelledby="sit-title">
      <div className="panel-head"><h2 id="sit-title">{again ? "Sit it again" : "How did you sit it?"}</h2></div>
      <p className="muted">{paperName(paper)} · {paper.parts.length} parts · {paper.parts.reduce((s, p) => s + p.marks, 0)} marks</p>
      <div className="row" role="radiogroup" aria-label="How it was sat">
        {CONDITIONS.map((c) => (
          <button key={c.value} role="radio" aria-checked={condition === c.value} className={condition === c.value ? "chosen" : ""} onClick={() => setCondition(c.value)}>
            {c.label}
          </button>
        ))}
      </div>
      <div className="row" style={{ marginTop: 14 }}>
        <label className="field">
          <span className="cap">Date sat</span>
          <input type="date" value={date} disabled={unknown} max={dayKey(Date.now())} onChange={(e) => setDate(e.target.value)} aria-label="Date sat" />
        </label>
        <label className="check">
          <input type="checkbox" checked={unknown} onChange={(e) => setUnknown(e.target.checked)} /> Old paper, date unknown
        </label>
      </div>
      <div className="row end-row">
        {onCancel && <button onClick={onCancel}>Cancel</button>}
        <button className="primary" disabled={!unknown && !date} onClick={() => onSit({ condition, satOn: unknown ? null : date })}>Start marking</button>
      </div>
    </section>
  );
}

/* ---------- Mark entry ---------- */

/** "4" → 4, "s", "-" or "skip" → skip, "" → not entered, anything else → invalid. */
function readMark(text: string, max: number): number | "skip" | undefined | null {
  const t = text.trim().toLowerCase();
  if (t === "") return undefined;
  if (t === "s" || t === "-" || t === "skip") return "skip";
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n <= max ? n : null;
}

function MarkEntry({ paper, attempt, spec, onSave, onEditMapping, onSitAgain, onDeleteSitting, onDeletePaper }: {
  paper: PaperView;
  attempt: AttemptView;
  spec: SubjectSpec | undefined;
  onSave: (marks: Record<string, number | "skip">) => Promise<boolean>;
  onEditMapping: () => void;
  onSitAgain: () => void;
  onDeleteSitting: () => Promise<boolean>;
  onDeletePaper: () => Promise<boolean>;
}) {
  const stored = marksFor(paper, attempt);
  const shown = (label: string) => (stored[label] === undefined ? "" : stored[label] === "skip" ? "skip" : String(stored[label]));
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(paper.parts.map((p) => [p.label, shown(p.label)])));
  const [active, setActive] = useState(0);
  const [confirm, setConfirm] = useState<"sitting" | "paper" | null>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);

  const changed: Record<string, number | "skip"> = {};
  const invalid = new Set<string>();
  for (const p of paper.parts) {
    const v = readMark(draft[p.label] ?? "", p.marks);
    if (v === null) invalid.add(p.label);
    else if (v !== undefined && v !== stored[p.label]) changed[p.label] = v;
  }
  const unsaved = Object.keys(changed).length;

  const save = async () => {
    if (invalid.size) return;
    await onSave(changed);
  };
  const focus = (i: number) => inputs.current[Math.max(0, Math.min(paper.parts.length - 1, i))]?.focus();

  // Selecting a topic in "Lost on this paper" jumps to its first missed mark.
  useEffect(() => {
    const on = (e: Event) => {
      const code = (e as CustomEvent<string>).detail;
      const i = paper.parts.findIndex((p) => p.topics.includes(code) && typeof stored[p.label] === "number" && (stored[p.label] as number) < p.marks);
      if (i >= 0) focus(i);
    };
    window.addEventListener("academy:jump", on);
    return () => window.removeEventListener("academy:jump", on);
  });

  return (
    <section className="panel" aria-labelledby="marks-title">
      <div className="panel-head">
        <h2 id="marks-title">Mark entry</h2>
        <span className="muted small keys">Enter ↓ next part · Shift + Enter ↑ previous · s = skipped</span>
      </div>
      <table className="parts marks">
        <thead><tr><th>Part</th><th className="wide-only">Spec</th><th>Topic</th><th className="num-col">Max</th><th className="num-col">Score</th></tr></thead>
        <tbody>
          {paper.parts.map((p, i) => (
            <tr key={p.label} className={i === active ? "active" : undefined}>
              <td className="mono">{showLabel(p.label)}</td>
              <td className="code wide-only">{p.topics.join("+")}</td>
              <td>{p.topics.map((t) => titleOf(spec, t)).join(" + ")}</td>
              <td className="num-col">{p.marks}</td>
              <td className="num-col">
                <input
                  ref={(el) => { inputs.current[i] = el; }}
                  className={`score${invalid.has(p.label) ? " invalid" : ""}`}
                  aria-label={`Score for ${showLabel(p.label)}, out of ${p.marks}`}
                  aria-invalid={invalid.has(p.label)}
                  inputMode="numeric"
                  enterKeyHint={i === paper.parts.length - 1 ? "done" : "next"}
                  autoComplete="off"
                  value={draft[p.label] ?? ""}
                  onFocus={(e) => { setActive(i); e.target.select(); }}
                  onChange={(e) => setDraft({ ...draft, [p.label]: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    if (e.shiftKey) focus(i - 1);
                    else if (i === paper.parts.length - 1) void save();
                    else focus(i + 1);
                  }}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {invalid.size > 0 && <p className="error" role="alert">A score must be a whole number up to the part's marks, or s for skipped.</p>}
      <div className="row spread end-row">
        <span className="muted small" data-testid="draft-state">{unsaved ? `Draft · ${unsaved} unsaved` : "Saved"}</span>
        <button className="primary" disabled={!unsaved || invalid.size > 0} onClick={() => void save()}>Save paper</button>
      </div>
      <div className="row more">
        <button className="link" onClick={onSitAgain}>Sit again</button>
        <button className="link" onClick={onEditMapping}>Correct the mapping</button>
        {confirm === null && (
          <>
            <button className="link" onClick={() => setConfirm("sitting")}>Delete this sitting</button>
            <button className="link" onClick={() => setConfirm("paper")}>Delete paper</button>
          </>
        )}
        {confirm && (
          <span className="row">
            <span className="error">Delete {confirm === "paper" ? "the paper and every sitting of it" : "this sitting"}? It leaves every figure, and stays in your export.</span>
            <button onClick={() => void (confirm === "paper" ? onDeletePaper() : onDeleteSitting()).then(() => setConfirm(null))}>Yes, delete</button>
            <button onClick={() => setConfirm(null)}>No</button>
          </span>
        )}
      </div>
    </section>
  );
}

/* ---------- Topics ---------- */

/** Marks lost per topic on one sitting. A part with two topics splits its lost marks equally (D-028). */
function LostOnPaper({ paper, attempt, spec }: { paper: PaperView; attempt: AttemptView; spec: SubjectSpec | undefined }) {
  const m = marksFor(paper, attempt);
  const lost = new Map<string, number>();
  for (const p of paper.parts) {
    const v = m[p.label];
    if (typeof v !== "number" || v >= p.marks) continue;
    for (const t of p.topics) lost.set(t, (lost.get(t) ?? 0) + (p.marks - v) / p.topics.length);
  }
  const rows = [...lost].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 5);
  if (!rows.length) return null;
  const top = rows[0]![1];
  return (
    <section className="panel" aria-labelledby="lost-title">
      <div className="panel-head"><h2 id="lost-title">Lost on this paper</h2><span className="cap">Marks lost</span></div>
      <ul className="topics">
        {rows.map(([code, n]) => (
          <li key={code}>
            <button className="topic" onClick={() => window.dispatchEvent(new CustomEvent("academy:jump", { detail: code }))}>
              <span className="code">{code}</span>
              <span className="name">{titleOf(spec, code)}</span>
              <span className="gold">−{Number.isInteger(n) ? n : n.toFixed(1)}</span>
            </button>
            <div className="bar violet"><i style={{ width: pct(n / top) }} /></div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Weakest topics across every paper, by marks at stake (D-041). */
function Weakest({ ranking, hasPapers }: { ranking: ReturnType<typeof rank>; hasPapers: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows: TopicRow[] = ranking.ranked.slice(0, 6);
  const waiting = ranking.notEnoughEvidence.length;
  return (
    <section className="panel" aria-labelledby="weak-title">
      <div className="panel-head"><h2 id="weak-title">Weakest topics</h2><span className="cap">At stake</span></div>
      {!rows.length && (
        <p className="muted small">
          {hasPapers ? "Not enough evidence yet. A topic needs about 5 marks from at least 2 papers before it is ranked." : "Log a past paper to start."}
        </p>
      )}
      <ul className="topics" data-testid="weakest">
        {rows.map((r) => (
          <li key={r.code}>
            <button className="topic" aria-expanded={open === r.code} onClick={() => setOpen(open === r.code ? null : r.code)}>
              <span className="code">{r.code}</span>
              <span className="name">{r.title}</span>
              <span className={r.label === "weak" ? "violet" : "muted"}>{pct(r.adjustedShare)} lost</span>
              <span className="gold">{r.atStake?.toFixed(1)}</span>
            </button>
            <div className="bar violet"><i style={{ width: pct(r.adjustedShare) }} /></div>
            {open === r.code && <p className="muted small">{explain(r)}</p>}
          </li>
        ))}
      </ul>
      {waiting > 0 && <p className="muted small">{waiting} topic{waiting === 1 ? "" : "s"} tried but not enough evidence yet.</p>}
    </section>
  );
}
