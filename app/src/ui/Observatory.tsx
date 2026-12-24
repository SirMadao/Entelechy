/**
 * Observatory: patterns across revision, focus and training, built to
 * ChatGPT's design (D-076). The figures and their rules are worked out in
 * shared/src/observatory.ts; this file only draws them. It stays still once a
 * screen has opened (D-071).
 */
import { british } from "./format";
import { useCallback, useEffect, useMemo, useState } from "react";
import { addDays, londonInstant, mondayOf, showClock } from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";
import { chronosLink, type Idea } from "../../../shared/src/ideas";
import {
  bestRise, compareHeadline, hours, hoursInWords, ideaInWindow, longDay, marksText, NEED, nextWeek, observe, planHeadline, topicHeadline, WINDOW_MIN, windowName,
  type BodyRow, type Observatory as Figures, type ObservatoryInput, type PaperStudy, type Suggestion,
} from "../../../shared/src/observatory";
import type { Night } from "../../../shared/src/health";
import { liveSession } from "../../../shared/src/xp";
import { loadTemplate } from "../db/chronos";
import { loadHealth } from "../db/health";
import { loadSport } from "../db/sport";
import { getMeta, setMeta } from "../db/write";
import { db, onNewRecords, useNow } from "../state";
import { AreaLine, Bars, Go, Heatmap, Panel, Thin, ThinPanel, WeekColumns, type ThinRow } from "./ObservatoryCharts";
import { GraphsScreen, useGraphs, YearPanel, type Graphs } from "./ObservatoryGraphs";
import { loadReview, ReviewWeek } from "./Review";
import { Loading } from "./Shell";
import "./Observatory.css";

const TABS = [["overview", "Overview"], ["graphs", "Graphs"], ["study", "Study"], ["focus", "Focus"], ["body", "Body"], ["review", "Weekly review"]] as const;
type Tab = (typeof TABS)[number][0];
const PAPER_KEY = "observatory.paper";

function tabFromHash(): Tab {
  if (location.hash.startsWith("#/review")) return "review";
  const asked = new URLSearchParams(location.hash.split("?")[1]).get("tab");
  return TABS.find(([id]) => id === asked)?.[0] ?? "overview";
}
const linkTo = (tab: Tab) => `#/observatory${tab === "overview" ? "" : `?tab=${tab}`}`;

const load = async () => {
  const [review, sport, template, paper, health] = await Promise.all([loadReview(), loadSport(db), loadTemplate(db), getMeta<string>(db, PAPER_KEY), loadHealth(db)]);
  return { review, results: sport.results, template, paper: paper ?? null, nights: health.nights };
};
type Data = Awaited<ReturnType<typeof load>>;

const date = (day: string, opts: Intl.DateTimeFormatOptions) => british(new Date(`${day}T12:00:00Z`), { timeZone: "UTC", ...opts });
const shortDate = (day: string) => date(day, { day: "numeric", month: "short" });
/** "11–17 Jan 2027" or "28 Dec – 3 Jan 2027". */
const weekText = (monday: string, month: "short" | "long" = "short") => {
  const sunday = addDays(monday, 6);
  const end = date(sunday, { day: "numeric", month, year: "numeric" });
  return monday.slice(0, 7) === sunday.slice(0, 7) ? `${Number(monday.slice(8))}–${end}` : `${date(monday, { day: "numeric", month })} – ${end}`;
};
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** Dan can page back, so the wording follows the week on show. */
const thatWeek = (o: Figures) => (o.current ? "this week" : "that week");
const weekSide = (o: Figures) => (o.current ? "This week so far" : "That week");
const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const listOf = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`);

/** Opens Academy on a paper's marks. */
const openPaper = (paperId: string) => { void setMeta(db, "academy.view", "papers"); void setMeta(db, "academy.paperId", paperId); };
const openAcademy = () => void setMeta(db, "academy.view", "overview");

/* ---------- what is missing, in ChatGPT's words where they fit ---------- */

const topicThin = (p: PaperStudy): ThinRow => {
  const more = NEED.topicPapers - p.scores.length;
  return {
    title: "Marks by topic", have: p.scores.length, need: NEED.topicPapers, unit: "papers",
    text: p.scores.length ? `${plural(more, "more timed paper")} for ${p.subject} ${p.name} will allow a topic comparison.` : "Mark three timed papers for the same exam to compare topics.",
    href: "#/academy", go: "Open Academy", onGo: openAcademy,
  };
};
const scoreThin = (p: PaperStudy): ThinRow => ({
  title: "Score history", have: p.scores.length, need: NEED.scoreLine, unit: "scores",
  text: p.scores[0] ? `${p.name} · ${p.scores[0].pct}%. A second comparable score will start the line.` : "Two timed papers for the same exam will start the line.",
  href: "#/academy", go: "Open Academy", onGo: openAcademy,
});
const timeThin = (o: Figures): ThinRow => ({
  title: "Time of day", have: o.focus.loggedDays, need: NEED.focusDays, unit: "days",
  text: "Time comparisons need five logged days in one week.", href: "#/sanctuary", go: "Open Sanctuary",
});
const bodyThin = (o: Figures): ThinRow => {
  const { trained, rest } = o.body.compare;
  const short = trained.days < NEED.bodyDays;
  const n = short ? trained.days : rest.days;
  return {
    title: "Study on training days", have: n, need: NEED.bodyDays, unit: short ? "training days" : "other days",
    text: trained.days + rest.days
      ? `Days can be compared once each group has four study logs. You have ${trained.days} with training and ${rest.days} without.`
      : "Study days can be compared from your first Athlete log on, once four have training and four don’t.",
    href: short ? "#/athlete" : "#/sanctuary", go: short ? "Open Athlete" : "Open Sanctuary",
  };
};

/* ---------- shared pieces ---------- */

function TopicBars({ p }: { p: PaperStudy }) {
  const rows = p.topics!.rows.slice(0, 4);
  const max = Math.max(...rows.map((r) => r.lost)) * 1.18;
  return <Bars label="Marks lost by topic" rows={rows.map((r, i) => ({ label: r.name, share: r.lost / max, value: marksText(r.lost), tone: i ? "cyan" : "gold" }))} />;
}
const otherTopics = (p: PaperStudy) => {
  const rest = p.topics!.rows.slice(4);
  return rest.length ? `${plural(rest.length, "other topic")} cost ${marksText(rest.reduce((s, r) => s + r.lost, 0))} more.` : "";
};
/** "Try June 2023 Q3b and Nov 2021 Q7 again." */
const retry = (p: PaperStudy) => `Try ${listOf(p.topics!.missed.map((m) => `${m.series} Q${m.label}`))} again.`;

function CompareBars({ c }: { c: Figures["body"]["compare"] }) {
  const max = Math.max(c.trained.meanMs, c.rest.meanMs) * 1.33;
  return (
    <Bars stacked label="Average daily study" rows={[
      { label: `Training logged · ${plural(c.trained.days, "day")}`, share: c.trained.meanMs / max, value: hours(c.trained.meanMs), tone: "cyan" },
      { label: `No training logged · ${plural(c.rest.days, "day")}`, share: c.rest.meanMs / max, value: hours(c.rest.meanMs), tone: "violet" },
    ]} />
  );
}

const planColumns = (o: Figures) => o.focus.days.map((d) => ({ name: d.name, ms: d.ms, target: d.plannedMs, future: d.future }));
const hasPlan = (o: Figures) => o.focus.plannedMs > 0;

function ScoreLine({ p }: { p: PaperStudy }) {
  return <AreaLine label={`${p.subject} ${p.name} scores`} points={p.scores.map((s) => ({ key: `${s.paperId}${s.on}`, x: shortDate(s.on), y: s.pct, title: s.series }))} />;
}
const skippedNote = (p: PaperStudy) => (p.scores.some((s) => s.skipped) ? " Skipped questions are left out." : "");

/* ---------- screens ---------- */

function Overview({ o, input, g }: { o: Figures; input: ObservatoryInput; g: Graphs }) {
  const p = o.study.paper;
  const f = o.focus;
  const c = o.body.compare;
  const plan = f.busiest ? ideaInWindow(input, o, f.busiest.start) : null;
  const thin: ThinRow[] = [];
  const found: React.ReactNode[] = [];
  const number = () => String(found.length + 1).padStart(2, "0");

  if (p.topics?.rows[0]) {
    const [first, second] = p.topics.rows;
    found.push(
      <Panel key="study" wide n={number()} title="Study" side={`Last ${NEED.topicPapers} timed ${p.subject} papers`}>
        <div className="obs-split">
          <div>
            <h3 className="big">{topicHeadline(p)}</h3>
            <p>{first!.name} accounted for {marksText(first!.lost)} of the {marksText(p.topics.lost)} marks you lost in {p.name}.{second ? ` ${second.name} was next at ${marksText(second.lost)}.` : ""}</p>
            <Go text={retry(p)} href="#/academy" go="Open Academy" onGo={() => openPaper(p.topics!.missed[0]!.paperId)} />
          </div>
          <div><TopicBars p={p} /><p className="obs-note">Marks lost by topic · {p.topics.available} marks available</p></div>
        </div>
      </Panel>,
    );
  } else thin.push({ ...topicThin(p), title: "Study" });

  if (f.busiest) {
    const top = f.busiest;
    found.push(
      <Panel key="focus" n={number()} title="Focus" side={plural(f.sessions, "session")}>
        <h3>You logged the most focus time from {windowName(top.start)}.</h3>
        <p>You logged {hours(top.ms)} of your {hours(f.heatMs)} in that window.</p>
        <WeekColumns plain label="Hours by two-hour window" days={f.heat.map((h) => ({ name: showClock(h.start).slice(0, 2), ms: h.days.reduce((a, b) => a + b, 0), tone: h.start === top.start ? "cyan" : "dim" }))} />
        <p className="obs-note">Hours by two-hour window · London time. This is when you logged time, not how well you concentrated.</p>
        <Go text={plan ? `Try a ${showClock(plan.start)} block on ${longDay(plan.day)}.` : "Look for a gap in that window."} href={chronosLink(plan ? [plan] : [])} go="Plan a block" />
      </Panel>,
    );
  } else if (hasPlan(o) && f.shortest) {
    found.push(
      <Panel key="focus" n={number()} title="Focus" side={plural(f.sessions, "session")}>
        <h3>{planHeadline(f, o.current)}</h3>
        <p>{longDay(f.shortest.day)} had the largest gap, with {hours(f.shortest.ms)} of {hours(f.shortest.plannedMs)} logged.</p>
        <WeekColumns label="Actual and planned focus" days={planColumns(o)} />
        <Go text={`Review ${longDay(f.shortest.day)}’s blocks.`} href={`#/chronos?day=${f.shortest.day}`} go="Open Chronos" />
      </Panel>,
    );
  } else thin.push({ ...timeThin(o), title: "Focus" });

  const compared = compareHeadline(c);
  if (compared) {
    found.push(
      <Panel key="body" n={number()} title="Body" side="Last 28 days">
        <h3>{compared}</h3>
        <p>Other commitments may differ on those days.</p>
        <CompareBars c={c} />
        <p className="obs-note">Average daily study · {plural(c.trained.days + c.rest.days, "day")} with study logged</p>
        <Go text={`Compare ${thatWeek(o)}’s study.`} href={linkTo("body")} go="Compare days" />
      </Panel>,
    );
  } else thin.push({ ...bodyThin(o), title: "Body" });

  return (
    <div className="obs-grid">
      <YearPanel g={g} side={<Go text="See each day’s sessions, your subjects, the 168-hour week and your months." href={linkTo("graphs")} go="All graphs" />} />
      {found}
      {thin.length > 0 && <ThinPanel title={found.length ? "Still gathering" : "Patterns"} rows={thin} />}
    </div>
  );
}

function Study({ o, onPaper }: { o: Figures; onPaper: (key: string) => void }) {
  const { paper: p, revision, exams, options } = o.study;
  const latest = p.scores[p.scores.length - 1];
  const before = p.scores[p.scores.length - 2];
  const max = Math.max(1, ...revision.rows.map((r) => r.ms)) * 1.14;
  const tones = ["cyan", "violet", "green"] as const;
  const change = latest && before ? latest.pct - before.pct : 0;
  return (
    <>
      <label className="obs-paper"><span className="cap">Exam paper</span>
        <select value={p.key} onChange={(e) => onPaper(e.target.value)}>
          {options.map((x) => <option key={x.key} value={x.key}>{x.label} ({plural(x.papers, "paper")})</option>)}
        </select>
      </label>
      <div className="obs-grid">
        <Panel title="Marks lost by topic" side={`${p.subject} · ${p.name}`}>
          {!p.topics ? <Thin row={topicThin(p)} /> : p.topics.rows.length === 0 ? <h3>You lost no marks on your last {NEED.topicPapers} papers.</h3> : <>
            <div className="obs-figure"><strong className="cyan" data-testid="marks-lost">{marksText(p.topics.lost)}</strong><span>of {p.topics.available} marks</span><b className="cyan">Last {NEED.topicPapers} timed papers</b></div>
            <TopicBars p={p} />
            <p className="obs-note">{p.topics.rows[0]!.name} accounts for {Math.round((100 * p.topics.rows[0]!.lost) / p.topics.lost)}% of the marks lost. {otherTopics(p)}</p>
            <Go text={retry(p)} href="#/academy" go="Open Academy" onGo={() => openPaper(p.topics!.missed[0]!.paperId)} />
          </>}
        </Panel>
        <Panel title="Past paper scores" side={`${p.subject} · ${p.name}`}>
          {!latest || !before ? <Thin row={scoreThin(p)} /> : <>
            <div className="obs-figure"><strong className="cyan">{latest.pct}%</strong><b className={change < 0 ? "gold" : "cyan"}>{change === 0 ? "No change" : `${change > 0 ? "+" : "−"}${plural(Math.abs(change), "point")}`} since {shortDate(before.on)}</b></div>
            <ScoreLine p={p} />
            <p className="obs-note">{p.scores.length} timed papers.{skippedNote(p)}</p>
          </>}
        </Panel>
        <Panel title="Revision by subject" side={weekSide(o)}>
          {revision.ms <= 0 ? <Thin row={{ title: "Revision hours", note: "None logged", text: "Use the timer for revision or a past paper to see hours here.", href: "#/sanctuary", go: "Open Sanctuary" }} /> : <>
            <div className="obs-figure"><strong className="cyan">{hours(revision.ms)}</strong><span>{plural(revision.sessions, "study session")}</span></div>
            <Bars label="Study by subject" rows={revision.rows.map((r, i) => ({ label: r.subject ?? "Unassigned", share: r.ms / max, value: hours(r.ms), tone: r.subject ? tones[i % 3]! : "dim" }))} />
            <p className="obs-note">Includes timed papers. Subjects are the ones you pick in Sanctuary, or the Chronos block at that time{revision.rows.some((r) => r.subject === null) ? ", so time without one is unassigned" : ""}.</p>
          </>}
        </Panel>
        <Panel title="Upcoming exams" side={`As of ${shortDate(o.asOf)}`}>
          {exams.length === 0 ? <Thin row={{ title: "Exams", note: "No dates saved", text: "Add a date to see the countdown for that paper.", href: "#/academy", go: "Set exam dates", onGo: openAcademy }} /> : (
            <ul className="obs-exams">
              {exams.slice(0, 4).map((e) => (
                <li key={`${e.subject}${e.name}`}><div><strong>{e.subject}</strong><small>{e.name}</small></div><time dateTime={e.day}>{shortDate(e.day)}</time><b className="cyan">{e.days === 0 ? "Today" : `${e.days}d`}</b></li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

function Focus({ o }: { o: Figures }) {
  const f = o.focus;
  const gap = f.ms - f.plannedMs;
  const planRow: ThinRow = { title: "Planned and actual", note: "No planned blocks", text: "Set a focus block to compare your plan with recorded time.", href: "#/chronos", go: "Plan a block" };
  if (!hasPlan(o) && !f.busiest) {
    return <div className="obs-grid"><ThinPanel title="Focus" rows={[
      { title: "Daily focus", note: `${hours(f.ms)} logged`, text: f.sessions ? `${plural(f.sessions, "session")} on ${plural(f.loggedDays, "day")}. The other days have no entries.` : `No focus sessions ${thatWeek(o)}.`, href: "#/sanctuary", go: "View sessions" },
      timeThin(o), planRow,
    ]} /></div>;
  }
  const names = f.reached.map((d) => longDay(d.day));
  const plannedDays = f.days.filter((d) => d.plannedMs > 0).length;
  // The heatmap leaves out quiet hours, and says which.
  const [first, last] = [f.heat[0]!.start, f.heat[f.heat.length - 1]!.start + WINDOW_MIN];
  const quiet = first === 0 && last === 1440 ? "" : ` No focus logged from ${last === 1440 ? "00:00" : showClock(last)} to ${first === 0 ? "24:00" : showClock(first)}.`;
  return (
    <div className="obs-grid">
      <Panel title="Daily focus" side={`${plural(f.loggedDays, "day")} · ${plural(f.sessions, "session")}`}>
        <div className="obs-figures">
          <div><strong className="cyan" data-testid="focus-actual">{hours(f.ms)}</strong><span>Actual focus</span></div>
          {hasPlan(o) && <div><strong className="gold" data-testid="focus-planned">{hours(f.plannedMs)}</strong><span>{o.current ? "Planned so far" : "Planned time"}</span></div>}
          {hasPlan(o) && <div><strong>{Math.round(gap / 60_000) === 0 ? "" : gap < 0 ? "−" : "+"}{hours(Math.abs(gap))}</strong><span>Difference</span></div>}
        </div>
        <WeekColumns label="Focus each day" days={planColumns(o)} legend={hasPlan(o)} />
        {f.shortest && <>
          <p className="obs-note">{longDay(f.shortest.day)} had the largest gap. You logged {hours(f.shortest.ms)} of {hours(f.shortest.plannedMs)} planned.</p>
          <Go text={`Review ${longDay(f.shortest.day)}’s blocks.`} href={`#/chronos?day=${f.shortest.day}`} go="Open Chronos" />
        </>}
      </Panel>
      <Panel title="Focus by time of day" side="Minutes">
        {!f.busiest ? <Thin row={timeThin(o)} /> : <>
          <h3>{capital(windowName(f.busiest.start))} was your busiest slot.</h3>
          <p>{capital(hoursInWords(f.busiest.ms))} across {plural(f.busiest.days, "day")}.</p>
          <Heatmap rows={f.heat} />
          <p className="obs-note">Each row covers two hours.{quiet}</p>
        </>}
      </Panel>
      <Panel wide title={`${capital(thatWeek(o))}’s plan`}>
        {!hasPlan(o) ? <Thin row={planRow} /> : <>
          <h3>{names.length ? `${listOf(names)} reached your planned hours.` : "No day reached its planned hours."}</h3>
          <p>{names.length} of {plural(plannedDays, "daily total")} reached. Matching totals don’t show whether you followed the planned times.</p>
        </>}
      </Panel>
    </div>
  );
}

const BODY: Record<BodyRow["kind"], { name: string; tone: string }> = {
  workout: { name: "Workouts", tone: "cyan" }, stretch: { name: "Stretches", tone: "green" }, run: { name: "Runs", tone: "violet" }, football: { name: "Football", tone: "gold" },
};

/** Each night of the week, by the morning it ended. */
function SleepWeek({ o, nights }: { o: Figures; nights: readonly Night[] }) {
  const by = new Map(nights.map((n) => [n.on, n]));
  const days = o.focus.days.map((d) => ({ name: d.name, future: d.future, night: by.get(d.day) }));
  const slept = days.flatMap((d) => (d.night ? [d.night] : []));
  const mean = slept.reduce((n, x) => n + x.ms, 0) / slept.length;
  return (
    <Panel wide title="Sleep" side={weekSide(o)}>
      {!slept.length ? <Thin row={{ title: "Hours slept", note: "None logged", text: "Tap Going to sleep on Cockpit at night, and I’m awake in the morning.", href: "#/cockpit", go: "Open Cockpit" }} /> : <>
        <h3 data-testid="sleep-mean">{slept.length === 1 ? `You slept ${hours(mean)} on the one night logged.` : `You slept ${hours(mean)} a night on average.`}</h3>
        <WeekColumns label="Sleep each night" days={days.map((d) => ({ name: d.name, future: d.future && !d.night, unlogged: !d.night, ms: d.night?.ms ?? 0, tone: "violet" }))} />
        <p className="obs-note">{plural(slept.length, "night")} logged, each shown on the morning you woke. Naps count towards their day.</p>
      </>}
    </Panel>
  );
}

function Body({ o, nights }: { o: Figures; nights: readonly Night[] }) {
  const b = o.body;
  const c = b.compare;
  const best = o.focus.days.reduce((a, d) => (d.studyMs > a.studyMs ? d : a));
  const football = o.focus.days.filter((d, i) => b.rows[3]!.days[i] && d.studyMs > 0 && d !== best)[0];
  return (
    <div className="obs-grid">
      <Panel title="Training log" side={weekSide(o)}>
        <div className="obs-figures">
          <div><strong className="cyan" data-testid="training-days">{b.trainingDays}</strong><span>{b.trainingDays === 1 ? "Training day" : "Training days"}</span></div>
          <div><strong className="green">{plural(b.stretchStreak, "day")}</strong><span>Stretch streak</span></div>
        </div>
        <table className="obs-log">
          <thead><tr><td />{o.focus.days.map((d) => <th key={d.day} scope="col">{d.name}</th>)}<td /></tr></thead>
          <tbody>
            {b.rows.map((r) => (
              <tr key={r.kind} data-tone={BODY[r.kind].tone}>
                <th scope="row">{BODY[r.kind].name}</th>
                {r.days.map((on, i) => <td key={i}><i data-on={on || undefined}>{on ? <><span aria-hidden="true">✓</span><span className="sr-only">Logged</span></> : <span className="sr-only">No entry</span>}</i></td>)}
                <td><b>{r.count}</b></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="obs-note">Training streak · {plural(b.trainingWeeks, "week")} with a workout, run or match in each. Stretches count separately. An empty day means nothing was logged.</p>
      </Panel>
      <Panel title="Study on training days" side="Last 28 days">
        {!c.ready ? <Thin row={bodyThin(o)} /> : <>
          <h3>{compareHeadline(c)}</h3>
          <p>Daily study time across {plural(c.trained.days + c.rest.days, "day")} with a study log.</p>
          <CompareBars c={c} />
          <p className="obs-note">Different schedules may explain some of the gap. This comparison cannot tell you why.</p>
        </>}
      </Panel>
      <Panel wide title={`Study ${thatWeek(o)}`} side={plural(o.focus.days.filter((d) => d.studyMs > 0).length, "study day")}>
        {best.studyMs <= 0 ? <Thin row={{ title: "Study by day", note: "None logged", text: "Use the timer for revision to compare your days.", href: "#/sanctuary", go: "Open Sanctuary" }} /> : (
          <div className="obs-split">
            <div>
              <h3>{longDay(best.day)} had the most study time.</h3>
              <p>You logged {hours(best.studyMs)} on {longDay(best.day)}.{football ? ` ${longDay(football.day)} included football and ${hours(football.studyMs)} of study.` : ""}</p>
              <Go text={o.current ? "Check next week’s fixtures." : "See the week after in Chronos."} href={`#/chronos?day=${addDays(o.monday, 7)}`} go="Open Chronos" />
            </div>
            <WeekColumns label="Study each day" training days={o.focus.days.map((d) => ({ name: d.name, ms: d.studyMs, future: d.future, tone: d.trained ? "cyan" : "violet" }))} />
          </div>
        )}
      </Panel>
      <SleepWeek o={o} nights={nights} />
    </div>
  );
}

/** Dan's plan for next week: suggestions to change here, then save one by one in Chronos. */
function NextWeek({ o, suggested }: { o: Figures; suggested: Suggestion[] }) {
  const monday = addDays(o.monday, 7);
  const today = dayKey(Date.now());
  const [editing, setEditing] = useState(false);
  const [mine, setMine] = useState<Suggestion[] | null>(null);
  const plan = mine ?? suggested;
  const change = (i: number, more: Partial<Idea>) => setMine(plan.map((s, k) => (k === i ? { ...s, ...more } : s)));
  const drafts = plan.filter((s) => !s.planned);
  const total = drafts.reduce((n, s) => n + s.min, 0);
  const days = [0, 1, 2, 3, 4, 5, 6].map((n) => addDays(monday, n)).filter((d) => d > today);
  const dayName = (d: string) => date(d, { weekday: "short", day: "numeric", month: "short" });
  return (
    <Panel wide title="My plan for next week" side={drafts.length > 0 && <button onClick={() => setEditing((e) => !e)}>{editing ? "Done" : "Edit plan"}</button>}>
      <h3>{weekText(monday, "long")}</h3>
      {plan.length === 0 ? <p className="empty-state">{mine ? "You removed every suggestion." : "No suggestions yet. They come from your papers, exams and revision time."}</p> : (
        <ul className="obs-plan">
          {plan.map((s, i) => (
            <li key={`${s.activityId}${s.text}`}>
              {editing && !s.planned ? <>
                <select aria-label={`Day for ${s.text}`} value={s.day} onChange={(e) => change(i, { day: e.target.value })}>{days.map((d) => <option key={d} value={d}>{dayName(d)}</option>)}</select>
                <strong>{s.text}</strong>
                <span className="obs-edit">
                  <input type="time" aria-label={`Start for ${s.text}`} value={showClock(s.start)} onChange={(e) => { const [h, m] = e.target.value.split(":").map(Number); if (e.target.value) { const start = h! * 60 + m!; change(i, { start, min: Math.min(s.min, 1440 - start) }); } }} />
                  <select aria-label={`Length of ${s.text}`} value={s.min} onChange={(e) => change(i, { min: Number(e.target.value) })}>
                    {[...new Set([15, 30, 45, 50, 60, 90, 120, 150, s.min])].sort((a, b) => a - b).filter((n) => s.start + n <= 1440).map((n) => <option key={n} value={n}>{n} min</option>)}
                  </select>
                  <button aria-label={`Remove ${s.text}`} onClick={() => setMine(plan.filter((_, k) => k !== i))}>×</button>
                </span>
              </> : <>
                <time dateTime={s.day}>{dayName(s.day)}</time><strong>{s.text}</strong>
                <span className="mono">{showClock(s.start)} · {s.min} min{s.planned ? " · already planned" : ""}</span>
              </>}
            </li>
          ))}
        </ul>
      )}
      <div className="obs-go">
        <p>{drafts.length ? `${plural(drafts.length, "draft block")} · ${hours(total * 60_000)}. Nothing is planned until you save it in Chronos.` : plan.length ? "Your planned blocks already cover these." : "You can still choose a block yourself."}</p>
        <a className={drafts.length ? "button primary" : "button"} href={drafts.length ? chronosLink(drafts) : `#/chronos?day=${monday}`}>{drafts.length ? "Review in Chronos" : "Open Chronos"} →</a>
      </div>
    </Panel>
  );
}

function Weekly({ o, input, data, now }: { o: Figures; input: ObservatoryInput; data: Data; now: number }) {
  const rise = useMemo(() => bestRise(input), [input]);
  const suggested = useMemo(() => nextWeek(input, o), [input, o]);
  const f = o.focus;
  // Without a better score, the best news is a kept plan or training.
  const good = f.reached.length > 0 ? { head: `You reached your planned focus on ${listOf(f.reached.map((d) => longDay(d.day)))}.`, text: `${hours(f.reached.reduce((n, d) => n + d.ms, 0))} logged across ${f.reached.length === 1 ? "that day" : "those days"}.` }
    : o.body.trainingDays > 0 ? { head: `You trained on ${plural(o.body.trainingDays, "day")}.`, text: `That makes ${plural(o.body.trainingWeeks, "week")} in a row with training.` }
      : f.ms > 0 ? { head: `You logged ${hours(f.ms)} of focus.`, text: `${plural(f.sessions, "session")} on ${plural(f.loggedDays, "day")}.` } : null;
  const over = londonInstant(addDays(o.monday, 14), 0) <= now;
  return (
    <>
      <div className="obs-grid">
        <Panel title="What went well" side={rise ? `${rise.paper.subject} · ${plural(rise.paper.scores.length, "timed paper")}` : undefined}>
          {rise ? <>
            <h3>Your {rise.paper.name} score rose from {rise.before.pct}% to {rise.after.pct}% {thatWeek(o)}.</h3>
            <ScoreLine p={rise.paper} />
            <p className="obs-note">{rise.before.available === rise.after.available ? `The two latest papers were each marked out of ${rise.after.available}.` : `The two latest papers were marked out of ${rise.before.available} and ${rise.after.available}.`}{skippedNote(rise.paper)}</p>
          </> : good ? <><h3>{good.head}</h3><p>{good.text}</p></>
            : <Thin row={{ title: "Nothing logged yet", note: `No records ${thatWeek(o)}`, text: "Focus, papers and training all count here.", href: "#/sanctuary", go: "Open Sanctuary" }} />}
        </Panel>
        <Panel title="Focus against plan" side={`${plural(f.loggedDays, "day")} · ${plural(f.sessions, "session")}`}>
          {!hasPlan(o) ? <Thin row={{ title: "Planned focus", note: "No planned blocks", text: f.ms ? `There is no plan to compare with your ${hours(f.ms)} of focus.` : "Plan a block to compare it with your focus.", href: "#/chronos", go: "Open Chronos" }} /> : <>
            <h3>{planHeadline(f, o.current)}</h3>
            <WeekColumns label="Actual and planned focus" days={planColumns(o)} />
            <p className="obs-key"><i data-tone="cyan" />{hours(f.ms)} actual<i data-tone="gold" />{hours(f.plannedMs)} planned</p>
          </>}
        </Panel>
        {!over && <NextWeek key={o.monday} o={o} suggested={suggested} />}
      </div>
      <ReviewWeek data={data.review} monday={o.monday} now={now} />
    </>
  );
}

/** Works out the graphs' pieces only on the screens that draw them. */
function WithGraphs({ input, children }: { input: ObservatoryInput; children: (g: Graphs) => React.ReactNode }) {
  return children(useGraphs(input));
}

export default function Observatory() {
  const now = useNow(60_000);
  const thisMonday = mondayOf(dayKey(now));
  // How many weeks back, so the page moves on by itself when a new week starts.
  const [back, setBack] = useState(0);
  const [tab, setTab] = useState(tabFromHash);
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = useCallback(() => load().then(setData, (err: unknown) => setError(err instanceof Error ? err.message : String(err))), []);
  useEffect(() => {
    void refresh();
    return onNewRecords(() => void refresh());
  }, [refresh]);
  useEffect(() => {
    const on = () => { if (/^#\/(observatory|review)/.test(location.hash)) setTab(tabFromHash()); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  const monday = addDays(thisMonday, -7 * back);
  const input = useMemo((): ObservatoryInput | null => data && {
    day: monday, now, sessions: data.review.sessions.map((s) => liveSession(s, now) ?? s), activities: data.review.activities.all, blocks: data.review.blocks,
    papers: data.review.academy.papers, attempts: data.review.academy.attempts, exams: data.review.academy.exams,
    workouts: data.review.athlete.workouts, athlete: data.review.athlete.events, results: data.results, template: data.template, paper: data.paper, nights: data.nights,
  }, [data, monday, now]);
  // The chosen paper is for the Study screen; the others show the one that matters most.
  const o = useMemo(() => input && observe(tab === "study" ? input : { ...input, paper: null }), [input, tab]);
  const pickPaper = (paper: string) => { setData((d) => d && { ...d, paper }); void setMeta(db, PAPER_KEY, paper); };

  if (error) return <section className="panel"><p className="error" role="alert">Could not read your records: {error}</p></section>;
  if (!input || !o || !data) return <Loading />;
  return (
    <div className="obs">
      <div className="obs-top">
        <nav aria-label="Observatory">{TABS.map(([id, name]) => <a key={id} href={linkTo(id)} aria-current={id === tab ? "page" : undefined}>{name}</a>)}</nav>
        <select className="obs-pick" aria-label="Observatory screen" value={tab} onChange={(e) => { location.hash = linkTo(e.target.value as Tab); }}>
          {TABS.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
        {tab !== "graphs" && <div className="obs-week" role="group" aria-label="Week">
          <button title="Previous week" aria-label="Week before" onClick={() => setBack((n) => n + 1)}>‹</button>
          <strong aria-live="polite">{weekText(monday)}</strong>
          <button title="Next week" aria-label="Week after" disabled={back === 0} onClick={() => setBack((n) => Math.max(0, n - 1))}>›</button>
        </div>}
      </div>
      <div key={tab}>
        {tab === "overview" && <WithGraphs input={input}>{(g) => <Overview o={o} input={input} g={g} />}</WithGraphs>}
        {tab === "graphs" && <WithGraphs input={input}>{(g) => <GraphsScreen g={g} />}</WithGraphs>}
        {tab === "study" && <Study o={o} onPaper={pickPaper} />}
        {tab === "focus" && <Focus o={o} />}
        {tab === "body" && <Body o={o} nights={data!.nights} />}
        {tab === "review" && <Weekly o={o} input={input} data={data} now={now} />}
      </div>
      <p className="obs-foot"><span>London time</span>{tab !== "graphs" && <span>{o.current ? "Week so far" : `Week ended ${shortDate(o.sunday)}`}</span>}</p>
    </div>
  );
}
