import "./Redo.css";
/**
 * Redo (D-095): past-paper questions that lost marks, back again a week later
 * and then three weeks after that. Shown on Academy's overview for every
 * subject at once, because the point is to mix them.
 */
import { useMemo, useRef, useState } from "react";
import { paperName } from "../../../shared/src/academy/papers";
import { dueIn, redoList, type RedoItem, type RedoResult } from "../../../shared/src/academy/redo";
import { daysText } from "../../../shared/src/academy/revision";
import { showLabel } from "../../../shared/src/academy/search";
import { subject, topicTitle } from "../../../shared/src/academy/subjects";
import { saveRedo, undoRedo, type AcademyData } from "../db/academy";
import { db, sync } from "../state";

/** Enough for one sitting; the rest wait their turn. */
const SHOWN = 5;
const SAID: Record<RedoResult, string> = { right: "Got it", wrong: "Not yet", drop: "Left out" };

const topicsOf = (item: Pick<RedoItem, "paper" | "topics">) => {
  const spec = subject(item.paper.subject);
  return item.topics.map((t) => (spec && topicTitle(spec, t)) ?? t).join(" + ");
};

export function Redo({ data, today, refresh }: { data: AcademyData; today: string; refresh: () => Promise<void> }) {
  const items = useMemo(() => redoList(data.papers, data.attempts, data.redos, data.exams, today), [data, today]);
  const [error, setError] = useState<string | null>(null);
  const working = useRef(false);
  const act = async (fn: () => Promise<unknown>) => {
    if (working.current) return;
    working.current = true;
    setError(null);
    try {
      await fn();
      await refresh();
      sync.soon();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      working.current = false;
    }
  };

  const due = items.filter((i) => dueIn(i, today) <= 0);
  const next = items.find((i) => dueIn(i, today) > 0);
  const done = data.redos.filter((r) => r.on === today).flatMap((r) => {
    const attempt = data.attempts.find((a) => a.id === r.attemptId && !a.deleted);
    const paper = attempt && data.papers.find((p) => p.id === attempt.paperId && !p.deleted);
    return paper ? [{ ...r, paper }] : [];
  });
  if (!items.length && !done.length) return null;

  return (
    <section className="panel redo" aria-labelledby="redo-title">
      <div className="panel-head">
        <h2 id="redo-title">Redo</h2>
        <span className="cap">{due.length ? `${due.length} due` : "All subjects"}</span>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {due.length > 0
        ? <p className="muted small">Questions you lost marks on. Try each again on paper without notes, then check the mark scheme.</p>
        : <p className="muted small" data-testid="redo-next">{next ? `Nothing due. Next one: ${paperName(next.paper)}, question ${showLabel(next.part)}, in ${daysText(dueIn(next, today))}.` : "Nothing left to redo."}</p>}
      <ul data-testid="redo-due">
        {due.slice(0, SHOWN).map((item) => {
          const name = `${paperName(item.paper)}, question ${showLabel(item.part)}`;
          const answer = (result: RedoResult) => void act(() => saveRedo(db, { attemptId: item.attemptId, part: item.part, result, on: today }));
          return (
            <li key={`${item.attemptId} ${item.part}`}>
              <div className="what">
                <strong>{paperName(item.paper)} · Q{showLabel(item.part)}</strong>
                <span className="muted small">{topicsOf(item)} · lost {item.lost} of {item.marks}{item.rights ? " · right once already" : ""}</span>
              </div>
              <div className="row">
                <button aria-label={`Got it: ${name}`} onClick={() => answer("right")}>Got it</button>
                <button aria-label={`Not yet: ${name}`} onClick={() => answer("wrong")}>Not yet</button>
                <button className="link" aria-label={`Leave out: ${name}`} onClick={() => answer("drop")}>Leave out</button>
              </div>
            </li>
          );
        })}
      </ul>
      {due.length > SHOWN && <p className="muted small">{due.length - SHOWN} more after these.</p>}
      {done.length > 0 && (
        <ul className="done" aria-label="Redone today">
          {done.map((r) => (
            <li key={r.id}>
              <span className="muted small">{SAID[r.result]} · {paperName(r.paper)} · Q{showLabel(r.part)}</span>
              <button className="link" aria-label={`Undo: ${paperName(r.paper)}, question ${showLabel(r.part)}`} onClick={() => void act(() => undoRedo(db, r.id))}>Undo</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
