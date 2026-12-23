import { EmptyState } from "./Shell";
import "./Readability.css";
import "./PanelStacks.css";
import "./StudyLayout.css";
/**
 * Academy overview, after Euly's Academy (Dan asked for it, 16 December 2026):
 * subject tabs, exam papers with days left, coverage, "Revise next" (D-051)
 * and a topic list filtered by paper, strand (e.g. Mechanics) and status. A topic is ticked "revised" here.
 */
import { useMemo, useRef, useState } from "react";
import { rankingInputs } from "../../../shared/src/academy/papers";
import { rank } from "../../../shared/src/academy/ranking";
import { daysBetween, daysText, lastRevised, reviseNext, topicStatus, type ExamDate, type TopicStatus } from "../../../shared/src/academy/revision";
import { SUBJECTS, sectionOf, subject as subjectById, topicInStrand, topicOnComponent, type SubjectSpec } from "../../../shared/src/academy/subjects";
import { dayKey } from "../../../shared/src/day";
import { setExamDate, tickTopic, untick, type AcademyData } from "../db/academy";
import { db, sync } from "../state";
import { SheetPanel } from "./SheetPanel";

const COLOURS: Record<string, string> = { "aqa-7357": "#ff9aa8", "edexcel-9fm0": "#af9bff", "ocr-h446": "#9be37a" };
const STATUS_TEXT: Record<TopicStatus, string> = { never: "Never revised", recent: "Recent", ok: "Revised", stale: "Stale", overdue: "Overdue" };
type Filter = "all" | "never" | "stale" | "overdue" | "recent";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" }, { id: "never", label: "Never revised" }, { id: "stale", label: "Stale" }, { id: "overdue", label: "Overdue" }, { id: "recent", label: "Recent" },
];

const shortDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const longDay = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function AcademyOverview({ data, subjectId, onSubject, onPapers, onSheet, refresh }: {
  data: AcademyData;
  subjectId: string;
  onSubject: (id: string) => void;
  onPapers: () => void;
  onSheet: () => void;
  refresh: () => Promise<void>;
}) {
  const spec = subjectById(subjectId) ?? SUBJECTS[0]!;
  const today = dayKey(Date.now());
  const [scope, setScope] = useState<string | null>(null); // a component, or all
  const [strand, setStrand] = useState<string | null>(null); // e.g. Mechanics, or all
  const [filter, setFilter] = useState<Filter>("all");
  const components = scope ? [scope] : Object.keys(spec.components);
  const inScope = (code: string) => topicInStrand(spec, strand, code) && components.some((c) => topicOnComponent(spec, c, code));

  const ranking = useMemo(() => {
    const inputs = rankingInputs(spec.id, data.papers, data.attempts);
    return rank(spec, inputs.papers, inputs.attempts, today);
  }, [data, spec, today]);
  const last = useMemo(() => lastRevised(data.ticks, spec.id), [data.ticks, spec.id]);
  const evidence = useMemo(() => new Map([...ranking.ranked, ...ranking.strong, ...ranking.notEnoughEvidence].map((r) => [r.code, r])), [ranking]);
  const statusOf = (code: string): TopicStatus => {
    const row = evidence.get(code);
    return topicStatus(last[code], today, !!(row?.lastEvidence && last[code] && row.lastEvidence > last[code]! && row.rawLost > 0));
  };

  const topics = spec.topics.filter(([code]) => inScope(code));
  const statuses = new Map(topics.map(([code]) => [code, statusOf(code)]));
  const count = (f: Filter) => (f === "all" ? topics.length : [...statuses.values()].filter((s) => s === f).length);
  const shown = topics.filter(([code]) => filter === "all" || statuses.get(code) === filter);
  const reviewed = topics.filter(([code]) => last[code]).length;
  const next = reviseNext(spec, ranking, last, today, components, 5, strand);
  const exams = data.exams.filter((e) => e.subject === spec.id);
  const papersLogged = data.papers.filter((p) => !p.deleted && p.subject === spec.id).length;

  const ticking = useRef(false);
  const toggle = async (code: string) => {
    if (ticking.current) return;
    ticking.current = true;
    try {
      // Another device or the Sheet can have ticked it today too: Undo clears them all, or the topic would stay ticked.
      const todays = data.ticks.filter((t) => t.subject === spec.id && t.topic === code && t.on === today);
      for (const t of todays) await untick(db, t.id);
      if (!todays.length) await tickTopic(db, spec.id, code, today);
      await refresh();
    } finally {
      ticking.current = false;
    }
    sync.soon();
  };

  // Topics grouped by section, in spec order.
  const groups: { section: string; rows: typeof shown }[] = [];
  for (const t of shown) {
    const s = sectionOf(spec, t[0]);
    const g = groups[groups.length - 1];
    if (g && g.section === s) g.rows.push(t);
    else groups.push({ section: s, rows: [t] });
  }

  return (
    <div className="overview">
      <section className="panel subjects" aria-label="Subjects">
        <div className="row">
          {SUBJECTS.map((s) => (
            <button key={s.id} className={s.id === spec.id ? "chosen" : ""} aria-pressed={s.id === spec.id} onClick={() => { onSubject(s.id); setScope(null); setStrand(null); }}>
              <i className="dot" style={{ background: COLOURS[s.id] }} />{s.name}
            </button>
          ))}
          <button className="end" onClick={onSheet}>Revision sheet →</button>
          <button className="primary" onClick={onPapers}>Past papers →</button>
        </div>
      </section>

      <div className="row scope" role="group" aria-label="Paper scope">
        <span className="cap">Paper scope</span>
        <button className={scope === null ? "chosen" : ""} aria-pressed={scope === null} onClick={() => setScope(null)}>All papers</button>
        {Object.entries(spec.components).map(([c, info]) => {
          const e = exams.find((x) => x.component === c);
          return (
            <button key={c} className={scope === c ? "chosen" : ""} aria-pressed={scope === c} onClick={() => setScope(c)}>
              {info.name}{e?.day ? ` / ${shortDay(e.day)}` : ""}
            </button>
          );
        })}
      </div>

      {spec.strands && (
        <div className="row scope" role="group" aria-label="Strand">
          <span className="cap">Strand</span>
          <button className={strand === null ? "chosen" : ""} aria-pressed={strand === null} onClick={() => setStrand(null)}>All strands</button>
          {Object.entries(spec.strands).map(([id, st]) => (
            <button key={id} className={strand === id ? "chosen" : ""} aria-pressed={strand === id} onClick={() => setStrand(id)}>{st.name}</button>
          ))}
        </div>
      )}

      <div className="overview-grid">
        <div className="overview-grid overview-stack">
        <section className="panel" aria-labelledby="next-title">
          <div className="panel-head"><h2 id="next-title">Revise next / {scope ? spec.components[scope]!.name : "All papers"}{strand ? ` / ${spec.strands?.[strand]?.name}` : ""}</h2></div>
          <p className="muted small">Topics losing you marks in past papers come first, then topics by time since you revised them.</p>
          {!next.length && <EmptyState>No suggestions for this paper yet. Choose a topic below to record a review.</EmptyState>}
          <ol className="next" data-testid="revise-next">
            {next.map((n) => (
              <li key={n.code} className={n.group}>
                <div><span className="code">{n.code}</span> {n.title}</div>
                <div className="muted small">{n.why}</div>
              </li>
            ))}
          </ol>
        </section>
        <ExamPapers spec={spec} exams={exams} today={today} refresh={refresh} />
        <SheetPanel />
        </div>
        <div className="overview-stack">
        <section className="panel" aria-labelledby="sum-title">
          <div className="panel-head"><h2 id="sum-title">{spec.name}</h2></div>
          <div className="stats-row">
            <div>
              <div className="muted">Coverage</div>
              <span className="big-num" data-testid="coverage">{reviewed}</span>
              <span className="mono"> of {topics.length} revised</span>
            </div>
            <div>
              <div className="muted">Past papers logged</div>
              <span className="big-num">{papersLogged}</span>
            </div>
          </div>
          <div className="bar"><i style={{ width: `${topics.length ? (100 * reviewed) / topics.length : 0}%` }} /></div>
        </section>
        <section className="panel" aria-labelledby="topics-title">
          <div className="panel-head"><h2 id="topics-title">Topics</h2></div>
          <div className="row filters" role="group" aria-label="Filter topics">
            {FILTERS.map((f) => (
              <button key={f.id} className={filter === f.id ? "chosen" : ""} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label} ({count(f.id)})
              </button>
            ))}
          </div>
          {!groups.length && <EmptyState>No topics match this filter. Select All to see the full list.</EmptyState>}
          {groups.length > 0 && <p className="tick-key">Use ✓ to mark a topic revised today. Select it again to undo.</p>}
          <div className="topic-list" role="group" aria-label="Revision topics" tabIndex={groups.length ? 0 : undefined}>
            {groups.map((g) => (
              <div key={g.section}>
                <h3>{spec.sections[g.section] ?? g.section}</h3>
                <ul>
                  {g.rows.map(([code, title]) => {
                    const st = statuses.get(code)!;
                    const statusId = `topic-status-${encodeURIComponent(code)}`;
                    const revisedToday = last[code] === today;
                    const age = last[code] ? daysBetween(last[code]!, today) : null;
                    return (
                      <li key={code}>
                        <span className="code">{code}</span>
                        <span className="name">{title}</span>
                        <span id={statusId} className={`status ${st}`}>{STATUS_TEXT[st]}{age !== null && st !== "recent" ? ` · ${age}d` : ""}</span>
                        <button className={`tick${revisedToday ? " done" : ""}`} aria-pressed={revisedToday} aria-describedby={statusId}
                          aria-label={revisedToday ? `Undo: revised ${title} today` : `Mark ${title} revised today`}
                          title={revisedToday ? "Revised today (click to undo)" : "Mark revised today"} onClick={() => void toggle(code)}>✓</button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
        </div>
      </div>
    </div>
  );
}

function ExamPapers({ spec, exams, today, refresh }: { spec: SubjectSpec; exams: ExamDate[]; today: string; refresh: () => Promise<void> }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [day, setDay] = useState("");
  const [session, setSession] = useState<"AM" | "PM">("PM");
  return (
    <section className="panel" aria-labelledby="exams-title">
      <div className="panel-head"><h2 id="exams-title">Exam papers</h2></div>
      <p className="muted small">Summer 2027. Check them against your statement of entry.</p>
      <ul className="exams">
        {exams.map((e) => {
          const name = spec.components[e.component]?.name ?? e.component;
          const left = e.day ? daysBetween(today, e.day) : null;
          return (
            <li key={e.component}>
              <span><strong>{name}</strong> <span className="mono muted">{e.code}</span></span>
              {editing === e.component ? (
                <span className="row">
                  <input type="date" aria-label={`Date of ${name}`} value={day} onChange={(x) => setDay(x.target.value)} />
                  <select aria-label={`Session of ${name}`} value={session} onChange={(x) => setSession(x.target.value as "AM" | "PM")}>
                    <option>AM</option><option>PM</option>
                  </select>
                  <button className="primary" onClick={async () => {
                    await setExamDate(db, { subject: spec.id, component: e.component, day: day || null, session });
                    setEditing(null);
                    await refresh();
                    sync.soon();
                  }}>Save</button>
                  <button onClick={() => setEditing(null)}>Cancel</button>
                </span>
              ) : (
                <>
                  <span className="muted">{e.day ? `${longDay(e.day)} ${e.session}` : "Date not set"}</span>
                  <span className="mono days">{left === null ? "" : left >= 0 ? daysText(left) : "done"}</span>
                  <button className="link" aria-label={`Edit ${name} date`} onClick={() => { setEditing(e.component); setDay(e.day ?? ""); setSession(e.session); }}>Edit</button>
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
