import { useLink } from "./useLink";
import "./Instruments.css";
import { Count } from "./HudEffects";
import "./MarkEntry.css";
/**
 * Academy: past papers, built to the V1 design (D-049, design/v1/).
 *
 * A new paper is mapped once by typing lines such as "2 5 integration by
 * parts" (R9, Dan's preference); a re-sit reuses the mapping (D-027). Marks go
 * in part by part (Enter for the next part, Shift+Enter for the previous).
 * Weakest topics use the approved ranking across every paper (D-041).
 */
import { Loading } from "./Shell";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { attemptTotal, marksFor, paperName, rankingInputs, type AttemptView, type PaperView } from "../../../shared/src/academy/papers";
import { paperGrade } from "../../../shared/src/academy/boundaries";
import { MISTAKE_LABEL, MISTAKE_TYPES, mistakeSummary } from "../../../shared/src/academy/mistakes";
import { explain, rank, type TopicRow } from "../../../shared/src/academy/ranking";
import { showLabel } from "../../../shared/src/academy/search";
import { AcademyOverview } from "./AcademyOverview";
import { RevisionPlan } from "./RevisionPlan";
import { MapPaper } from "./MapPaper";
import { SheetTable } from "./SheetTable";
import { SUBJECTS, subject, topicTitle, type SubjectSpec } from "../../../shared/src/academy/subjects";
import { dayKey } from "../../../shared/src/day";
import type { MistakeType, SatCondition } from "../../../shared/src/records";
import { createAttempt, createPaper, deleteAttempt, deletePaper, editPaper, loadAcademy, saveMarks, type AcademyData } from "../db/academy";
import { loadPlan } from "../db/revision-plan";
import { getMeta, setMeta } from "../db/write";
import { db, onNewRecords, sync } from "../state";

const SELECTED = "academy.paperId";
const VIEW = "academy.view";
const SUBJECT = "academy.subject";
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
  const [data, setData] = useState<AcademyData>({ papers: [], attempts: [], ticks: [], exams: [], redos: [] });
  const [plan, setPlan] = useState<Awaited<ReturnType<typeof loadPlan>> | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [mode, setMode] = useState<"marks" | "map" | "edit" | "sit">("marks");
  /** The paper Nexus was asked to log that isn't here yet. */
  const [start, setStart] = useState<{ subject: string; component: string; series: string } | undefined>();
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<"overview" | "papers" | "sheet">("overview");
  const [subjectId, setSubjectId] = useState<string>(SUBJECTS[0]!.id);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [d, p] = await Promise.all([loadAcademy(db), loadPlan(db)]);
    setData(d);
    setPlan(p);
  }, []);
  useEffect(() => {
    void (async () => {
      const [d, pl, sel, v, sub] = await Promise.all([loadAcademy(db), loadPlan(db), getMeta<string>(db, SELECTED), getMeta<"overview" | "papers" | "sheet">(db, VIEW), getMeta<string>(db, SUBJECT)]);
      if (v) setView(v);
      if (sub && subject(sub)) setSubjectId(sub);
      setData(d);
      setPlan(pl);
      const live = d.papers.filter((p) => !p.deleted);
      const pick = live.find((p) => p.id === sel)?.id ?? live[live.length - 1]?.id ?? null;
      setSelected(pick);
      if (!pick) setMode("map");
      setLoaded(true);
    })();
  }, []);
  useEffect(() => onNewRecords(() => void refresh()), [refresh]);

  const papers = data.papers.filter((p) => !p.deleted);
  const paper = papers.find((p) => p.id === selected) ?? null;
  const sittings = paper ? data.attempts.filter((a) => a.paperId === paper.id && !a.deleted) : [];
  const attempt = sittings.find((a) => a.id === attemptId) ?? sittings[sittings.length - 1] ?? null;
  const spec = paper ? subject(paper.subject) : SUBJECTS[0];

  const choose = (id: string) => {
    if (id === NEW) {
      setStart(undefined);
      setMode("map");
      return;
    }
    setSelected(id);
    setAttemptId(null);
    setMode("marks");
    void setMeta(db, SELECTED, id);
  };

  /** Runs a change, then reloads and syncs. A second press while one is running does nothing, so a double click can't save twice. */
  const working = useRef(false);
  const act = async (fn: () => Promise<unknown>) => {
    if (working.current) return false;
    working.current = true;
    setError(null);
    try {
      await fn();
      await refresh();
      sync.soon();
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return false;
    } finally {
      working.current = false;
    }
  };

  useLink("academy", (q) => {
    const sub = q.get("subject"), id = q.get("paper"), v = q.get("view");
    if (sub && subject(sub)) { setSubjectId(sub); void setMeta(db, SUBJECT, sub); }
    if (v === "overview" || v === "papers" || v === "sheet") { setView(v); void setMeta(db, VIEW, v); }
    if (id && papers.some((p) => p.id === id)) choose(id);
    const asked = q.get("subject"), component = q.get("component"), series = q.get("series");
    if (v === "map" && asked && component && series) {
      setView("papers");
      setStart({ subject: asked, component, series });
      setMode("map");
    }
  }, loaded);

  const ranking = useMemo(() => {
    if (!spec) return null;
    const inputs = rankingInputs(spec.id, data.papers, data.attempts);
    return rank(spec, inputs.papers, inputs.attempts, dayKey(Date.now()));
  }, [data, spec]);

  if (!loaded) return <Loading />;

  const total = paper && attempt ? attemptTotal(paper, attempt) : null;
  const showMarks = paper && mode === "marks";

  const showView = (v: "overview" | "papers" | "sheet") => { setView(v); void setMeta(db, VIEW, v); };
  if (view === "overview") {
    return (
      <>
      {plan && <RevisionPlan plan={plan} data={data} refresh={refresh} onPapers={() => showView("papers")} />}
      <AcademyOverview
        data={data}
        subjectId={subjectId}
        onSubject={(id) => { setSubjectId(id); void setMeta(db, SUBJECT, id); }}
        onPapers={() => showView("papers")}
        onSheet={() => showView("sheet")}
        refresh={refresh}
      />
      </>
    );
  }

  if (view === "sheet") {
    return <SheetTable subjectId={subjectId} onSubject={(id) => { setSubjectId(id); void setMeta(db, SUBJECT, id); }} onBack={() => showView("overview")} />;
  }

  if (mode === "map" && spec) {
    return (
      <>
      {error && <p className="error" role="alert">{error}</p>}
      <MapPaper
        key={start ? `${start.subject} ${start.component} ${start.series}` : "new"}
        start={start}
        spec={spec}
        onCancel={papers.length ? () => setMode("marks") : () => showView("overview")}
        back={{ label: "Back to Academy", onClick: () => { if (papers.length) setMode("marks"); showView("overview"); } }}
        onSave={async (body) => {
          let id = "";
          const ok = await act(async () => { id = await createPaper(db, body); });
          if (ok) {
            choose(id);
            setMode("sit");
          }
          return ok;
        }}
      />
      </>
    );
  }
  if (mode === "edit" && paper && spec) {
    return (
      <>
      {error && <p className="error" role="alert">{error}</p>}
      <MapPaper
        key={paper.id}
        spec={spec}
        initial={paper}
        onCancel={() => setMode("marks")}
        back={{ label: "Back to the paper", onClick: () => setMode("marks") }}
        onSave={async (body) => {
          const ok = await act(() => editPaper(db, paper.id, body));
          if (ok) setMode("marks");
          return ok;
        }}
      />
      </>
    );
  }

  return (
    <div className="academy">
      <section className="strip" aria-label="Past paper">
        <button className="back" onClick={() => showView("overview")}>← Overview</button>
        <h2>Past paper</h2>
        <select aria-label="Paper" value={paper?.id ?? NEW} onChange={(e) => choose(e.target.value)}>
          {papers.map((p) => <option key={p.id} value={p.id}>{paperName(p)}</option>)}
          <option value={NEW}>+ Map a new paper</option>
        </select>
        {paper && sittings.length > 1 && (
          <select aria-label="Sitting" value={attempt?.id} onChange={(e) => setAttemptId(e.target.value)}>
            {sittings.map((a) => <option key={a.id} value={a.id}>{sittingName(a)}</option>)}
          </select>
        )}
        {paper && sittings.length === 1 && attempt && <span className="muted">{sittingName(attempt)}</span>}
        {total && mode === "marks" && (
          <span className="cap cyan end" data-testid="parts-marked">{total.entered} / {paper!.parts.length} parts marked</span>
        )}
      </section>
      {error && <p className="error" role="alert">{error}</p>}

      <div className="academy-grid">
        <div>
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
              onSave={(marks, mistakes) => act(() => saveMarks(db, attempt.id, marks, mistakes))}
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
                <svg className="score-arc" width="40" height="40" viewBox="0 0 40 40" aria-hidden="true">
                  <circle r="16" cx="20" cy="20" fill="none" stroke="var(--line)" strokeWidth="3"/>
                  <circle key={total.scored} r="16" cx="20" cy="20" fill="none" stroke="var(--accent)" strokeWidth="3" transform="rotate(-90 20 20)" pathLength="100" strokeDasharray={`${total.available?total.scored*100/total.available:0} 100`}/>
                </svg>
                <span className="holo" data-testid="paper-score"><Count value={total.scored}/></span>
                <span className="mono"> / {total.available} marks{total.skipped ? ` · ${total.skipped} skipped` : ""}</span>
              </div>
              <div className="bar"><i style={{ width: pct(total.available ? total.scored / total.available : 0) }} /></div>
              <div className="row spread">
                <span className="mono">{total.available - total.scored} marks lost</span>
                <span className="display cyan big">{total.available ? pct(total.scored / total.available) : "–"}</span>
              </div>
              <GradeLine paper={paper} attempt={attempt} spec={spec} />
              {total.fullyLogged && <p className="gold small" data-testid="fully-logged">Fully logged</p>}
              {total.complete && !total.fullyLogged && <p className="muted small">Complete with skipped parts. The logging award is for a whole paper.</p>}
            </section>
          )}
          {showMarks && attempt && <LostOnPaper paper={paper} attempt={attempt} spec={spec} />}
          {ranking && <Weakest ranking={ranking} hasPapers={papers.length > 0} />}
          {spec && <MistakeTypes data={data} subjectId={spec.id} />}
        </aside>
      </div>
    </div>
  );
}

/** The standard this mark reached on the board's own figures for that year (D-096). */
function GradeLine({ paper, attempt, spec }: { paper: PaperView; attempt: AttemptView; spec: SubjectSpec | undefined }) {
  const g = paperGrade(paper, attempt, spec?.components[paper.component]?.marks);
  if (!g) return null;
  return (
    <p className="small" data-testid="paper-grade">
      <strong>{g.grade ? `${g.grade} standard` : "Below an E"} in June {g.year}.</strong>{" "}
      <span className="muted">
        {g.next ? `${g.next.marks} more mark${g.next.marks === 1 ? "" : "s"} for ${g.next.grade}.` : ""}
        {attempt.condition === "timed" ? "" : ` Sat ${attempt.condition === "help" ? "with help" : "untimed"}, so the real thing may be lower.`}
      </span>
    </p>
  );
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
      <div className="row panel-actions">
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

/** Scores as typed and mistake types chosen, for parts not saved yet. */
interface MarksDraft { scores: Record<string, string>; why: Record<string, MistakeType | null> }

function MarkEntry({ paper, attempt, spec, onSave, onEditMapping, onSitAgain, onDeleteSitting, onDeletePaper }: {
  paper: PaperView;
  attempt: AttemptView;
  spec: SubjectSpec | undefined;
  onSave: (marks: Record<string, number | "skip">, mistakes: Record<string, MistakeType | null>) => Promise<boolean>;
  onEditMapping: () => void;
  onSitAgain: () => void;
  onDeleteSitting: () => Promise<boolean>;
  onDeletePaper: () => Promise<boolean>;
}) {
  const stored = marksFor(paper, attempt);
  const shown = (label: string) => (stored[label] === undefined ? "" : stored[label] === "skip" ? "skip" : String(stored[label]));
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(paper.parts.map((p) => [p.label, shown(p.label)])));
  const [why, setWhy] = useState<Record<string, MistakeType | null>>(() => ({ ...attempt.mistakes }));
  // Marks typed but not saved are kept on this device, so leaving the paper or a reload loses nothing.
  const draftKey = `academy.marks.${attempt.id}`;
  const [ready, setReady] = useState(false);
  const kept = useRef(false);
  useEffect(() => {
    let live = true;
    void getMeta<MarksDraft | null>(db, draftKey).then((d) => {
      if (!live) return;
      if (d) {
        kept.current = true;
        const known = new Set(paper.parts.map((p) => p.label));
        const only = <T,>(o: Record<string, T>) => Object.fromEntries(Object.entries(o).filter(([label]) => known.has(label)));
        setDraft((now) => ({ ...now, ...only(d.scores) }));
        setWhy((now) => ({ ...now, ...only(d.why) }));
      }
      setReady(true);
    }, () => setReady(true));
    return () => { live = false; };
  }, []);
  // Marks saved on another device replace the ones shown here, except where Dan has typed something different.
  const base = useRef({ scores: draft, why });
  useEffect(() => {
    const was = base.current;
    const scores = Object.fromEntries(paper.parts.map((p) => [p.label, shown(p.label)]));
    base.current = { scores, why: { ...attempt.mistakes } };
    setDraft((now) => {
      const next = { ...now };
      for (const [label, v] of Object.entries(scores)) if ((now[label] ?? "") === (was.scores[label] ?? "")) next[label] = v;
      return next;
    });
    setWhy((now) => {
      const next = { ...now };
      for (const p of paper.parts) if ((now[p.label] ?? null) === (was.why[p.label] ?? null)) next[p.label] = attempt.mistakes[p.label] ?? null;
      return next;
    });
  }, [attempt, paper]);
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
  const changedWhy: Record<string, MistakeType | null> = {};
  for (const p of paper.parts) {
    const now = why[p.label] ?? null;
    if (now !== (attempt.mistakes[p.label] ?? null)) changedWhy[p.label] = now;
  }
  const unsaved = Object.keys(changed).length + Object.keys(changedWhy).length;
  useEffect(() => {
    if (!ready) return;
    const scores = Object.fromEntries(Object.entries(draft).filter(([label, v]) => v.trim() !== "" && (label in changed || invalid.has(label))));
    const any = Object.keys(scores).length + Object.keys(changedWhy).length > 0;
    if (!any && !kept.current) return;
    kept.current = any;
    void setMeta(db, draftKey, any ? { scores, why: changedWhy } satisfies MarksDraft : null);
  }, [draft, why, attempt, ready]);
  /** A part shows the mistake-type choice once its score in the box is below its marks. */
  const lostHere = (label: string, max: number) => {
    const v = readMark(draft[label] ?? "", max);
    return typeof v === "number" && v < max;
  };

  const save = async () => {
    if (invalid.size) return;
    await onSave(changed, changedWhy);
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
        <thead><tr><th>Part</th><th className="wide-only">Spec</th><th>Topic</th><th className="num-col">Max</th><th className="num-col">Score</th><th>Why lost</th><th>Skip</th></tr></thead>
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
                  onBlur={() => {
                    // A saved mark can be changed or skipped, not removed, so an emptied box goes back to the mark that still counts.
                    if (!(draft[p.label] ?? "").trim() && stored[p.label] !== undefined) setDraft((now) => ({ ...now, [p.label]: shown(p.label) }));
                  }}
                  onKeyDown={(e) => {
                    if (e.key !== "Enter") return;
                    e.preventDefault();
                    if (e.shiftKey) focus(i - 1);
                    else if (i === paper.parts.length - 1) void save();
                    else focus(i + 1);
                  }}
                />
              </td>
              <td className="loss">
                {lostHere(p.label, p.marks) && (
                  <select
                    className="mistake"
                    aria-label={`Why marks were lost on ${showLabel(p.label)}`}
                    value={why[p.label] ?? ""}
                    onChange={(e) => setWhy({ ...why, [p.label]: (e.target.value || null) as MistakeType | null })}
                  >
                    <option value="">Not sure</option>
                    {MISTAKE_TYPES.map((t) => <option key={t} value={t}>{MISTAKE_LABEL[t]}</option>)}
                  </select>
                )}
              </td>
              <td className="skip-cell">
                <button type="button" aria-label={`Skip ${showLabel(p.label)}`} onClick={() => {
                  setDraft({ ...draft, [p.label]: "skip" });
                  if (i + 1 < paper.parts.length) focus(i + 1);
                }}>Skip</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {invalid.size > 0 && <p className="error" role="alert">A score must be a whole number up to the part's marks, or s for skipped.</p>}
      <div className="row spread end-row mark-save">
        <strong className="mono">{paper.parts.filter(p => readMark(draft[p.label] ?? "", p.marks) != null).length} / {paper.parts.length} marked</strong>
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

/** Which kind of mistake costs the most marks in this subject (D-025). */
function MistakeTypes({ data, subjectId }: { data: AcademyData; subjectId: string }) {
  const sum = mistakeSummary(data.papers, data.attempts, { subject: subjectId });
  if (!sum.lost) return null;
  const top = sum.rows[0]?.marks ?? 0;
  return (
    <section className="panel" aria-labelledby="mistakes-title">
      <div className="panel-head"><h2 id="mistakes-title">Mistake types</h2><span className="cap">Marks lost</span></div>
      {!sum.rows.length && <p className="muted small">Pick why you lost marks on a part (in Mark entry) to see which kind of mistake costs you most.</p>}
      <ul className="topics" data-testid="mistake-types">
        {sum.rows.map((r) => (
          <li key={r.type}>
            <div className="topic">
              <span className="name">{r.label}</span>
              <span className="muted">{pct(r.share)}</span>
              <span className="gold">−{r.marks}</span>
            </div>
            <div className="bar violet"><i style={{ width: pct(top ? r.marks / top : 0) }} /></div>
          </li>
        ))}
      </ul>
      {sum.rows.length > 0 && sum.untagged.marks > 0 && <p className="muted small">{sum.untagged.marks} lost mark{sum.untagged.marks === 1 ? "" : "s"} not tagged yet.</p>}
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
