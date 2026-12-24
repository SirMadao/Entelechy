/**
 * The revision plan at the top of Academy (D-095): this week's topics and
 * papers, whether Dan is keeping up, and anything missed.
 */
import { useRef, useState } from "react";
import { itemState, standing, weekFor, type RevisionPlan as Plan, type PlanItem } from "../../../shared/src/academy/plan";
import { subject, SUBJECTS, topicTitle } from "../../../shared/src/academy/subjects";
import { addDays } from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";
import { toggleTick, type AcademyData } from "../db/academy";
import { importPlan, toggleItem } from "../db/revision-plan";
import { db, sync } from "../state";
import { british } from "./format";
import "./RevisionPlan.css";

const shortDay = (day: string) => british(new Date(`${day}T12:00:00Z`), { day: "numeric", month: "short", timeZone: "UTC" });
const topics = (n: number) => `${n} ${n === 1 ? "topic" : "topics"}`;

export function RevisionPlan({ plan, data, refresh, onPapers }: { plan: Plan; data: AcademyData; refresh: () => Promise<void>; onPapers: () => void }) {
  const today = dayKey(Date.now());
  const [picked, setPicked] = useState<string | null>(null); // the Monday of the week shown, or this week
  const [problem, setProblem] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const working = useRef(false);

  const run = async (work: () => Promise<unknown>) => {
    if (working.current) return;
    working.current = true;
    try {
      await work();
      setProblem(null);
      await refresh();
      sync.soon();
    } catch (err) {
      setProblem(err instanceof Error ? err.message : String(err));
    } finally {
      working.current = false;
    }
  };
  const loader = (
    <>
      <button onClick={() => file.current?.click()}>{plan.weeks.length ? "Load another plan" : "Load a plan file"}</button>
      <input ref={file} type="file" hidden accept=".json,application/json" aria-label="Revision plan file" onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (f) void run(async () => { await importPlan(db, await f.text(), f.name); setPicked(null); });
      }} />
    </>
  );
  const error = problem && <p className="error" role="alert">{problem}</p>;

  if (!plan.weeks.length) {
    return (
      <section className="panel revision-plan rp-empty" aria-labelledby="plan-title">
        <h2 id="plan-title">Revision plan</h2>
        <p className="muted small">Load your plan to see each week's topics here.</p>
        {loader}
        {error}
      </section>
    );
  }

  const current = weekFor(plan, today);
  const found = plan.weeks.findIndex((w) => w.start === picked);
  const at = found === -1 ? current : found;
  const week = plan.weeks[at]!;
  const end = addDays(week.start, 6);
  const ahead = week.start > today;
  const rows = week.items.map((item) => ({ item, state: itemState(item, week, plan, data, today) }));
  const done = rows.filter((r) => r.state.done).length;
  const s = standing(plan, data.ticks, today);
  const missed = s.due - s.done;
  const groups = [...SUBJECTS.map((x) => ({ id: x.id as string | null, name: x.name })), { id: null, name: "Other" }]
    .map((g) => ({ ...g, rows: rows.filter((r) => r.item.subject === g.id) })).filter((g) => g.rows.length);
  const go = (i: number) => setPicked(i === current ? null : plan.weeks[i]!.start);
  const detail = (item: PlanItem) => {
    const spec = item.subject ? subject(item.subject) : undefined;
    return spec && item.topics ? item.topics.map((t) => topicTitle(spec, t)).join(", ") : undefined;
  };

  return (
    <section className="panel revision-plan" aria-labelledby="plan-title">
      <div className="panel-head">
        <h2 id="plan-title">Revision plan</h2>
        <div className="row rp-weeks" role="group" aria-label="Week of the plan">
          <button aria-label="Previous week" disabled={at === 0} onClick={() => go(at - 1)}>‹</button>
          <button disabled={at === current} onClick={() => setPicked(null)}>{today < plan.weeks[0]!.start ? "First week" : "This week"}</button>
          <button aria-label="Next week" disabled={at === plan.weeks.length - 1} onClick={() => go(at + 1)}>›</button>
        </div>
      </div>
      {error}
      <div className="rp-now">
        <div>
          <p className="rp-week"><strong>{week.title}</strong> <span className="mono muted">{shortDay(week.start)} to {shortDay(end)}</span></p>
          <p className="muted small" data-testid="plan-week">{done} of {week.items.length} done{week.note ? ` · ${week.note}` : ""}</p>
        </div>
        <p className="rp-standing" data-testid="plan-standing" data-behind={!s.onTrack || undefined}>
          <strong>{!s.due ? "Starting out" : s.onTrack ? "On track" : `${topics(missed)} behind`}</strong>
          <span className="muted small">{s.due ? `${s.done} of ${topics(s.due)} due so far are ticked` : "Your first full week is still going"}</span>
        </p>
      </div>
      <div className="rp-subjects">
        {groups.map((g) => (
          <section key={g.id ?? "other"} aria-label={g.name}>
            <h3>{g.name}</h3>
            <ul>
              {g.rows.map(({ item, state }) => {
                // A tick from an earlier day is a record of that day, and a logged paper is its own proof.
                const fixed = state.done && (state.logged || (!!item.topics && !state.today.length));
                const covers = detail(item);
                return (
                  <li key={item.id}>
                    {item.when && <span className="mono muted rp-when">{item.when}</span>}
                    <span className="rp-title">
                      {item.title}
                      {covers && <small className="muted">{covers}</small>}
                      {item.paper && !state.logged && !ahead && <button className="link" onClick={onPapers}>Log it in Past papers</button>}
                      {state.logged && <small className="muted">Logged in Past papers</small>}
                    </span>
                    <button className={`tick${state.done ? " done" : ""}`} aria-pressed={state.done} disabled={fixed || (ahead && !state.done)}
                      aria-label={state.done ? fixed ? `${item.title}: done` : `Undo: ${item.title}` : `Mark done: ${item.title}`}
                      title={state.done ? fixed ? "Done" : "Done (click to undo)" : ahead ? "Opens when the week starts" : item.topics ? `Tick ${topics(state.left.length)} revised today` : "Mark done"}
                      onClick={() => void run(() => toggleItem(db, item, state, data.ticks, today))}>✓</button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <div className="row rp-foot">
        {s.catchUp.length > 0 && (
          <details>
            <summary>{missed ? `${topics(missed)} from earlier weeks` : "Caught up today"}</summary>
            <ul>
              {s.catchUp.map((c) => {
                const title = topicTitle(subject(c.subject)!, c.topic);
                return (
                  <li key={`${c.subject}/${c.topic}`}>
                    <span className="mono muted rp-when">{shortDay(c.week)}</span>
                    <span className="rp-title">{title}<small className="muted">{subject(c.subject)!.name}</small></span>
                    <button className={`tick${c.doneToday ? " done" : ""}`} aria-pressed={c.doneToday} aria-label={`${c.doneToday ? "Undo" : "Catch up"}: ${title}`}
                      onClick={() => void run(() => toggleTick(db, data.ticks, c.subject, c.topic, today))}>✓</button>
                  </li>
                );
              })}
            </ul>
          </details>
        )}
        {loader}
      </div>
    </section>
  );
}
