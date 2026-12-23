/**
 * Dan's sleep button on Cockpit (D-086): one tap when going to sleep, one when
 * awake, and a list where a forgotten tap can be put right.
 */
import { useRef, useState } from "react";
import { parseClock } from "../../../shared/src/chronos";
import { dayKey } from "../../../shared/src/day";
import { FORGOT_MS, sleeping, sleepTimes, type Health, type Slept } from "../../../shared/src/health";
import { deleteSleep, fallAsleep, saveSleep, wakeUp } from "../db/health";
import { db, sync } from "../state";
import { duration, timeOfDay } from "./format";
import { Icon } from "./Icon";
import "./SleepBar.css";

const RECENT = 7;
const shortDay = (at: number) => new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/London" }).format(at);
interface Form { id: string | null; on: string; from: string; to: string }

export function SleepBar({ health, now, changed }: { health: Health; now: number; changed: () => Promise<void> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const open = sleeping(health);
  const forgot = open !== null && now - open.from > FORGOT_MS;
  const last = health.nights.at(-1);
  const today = dayKey(now);

  const run = async (work: () => Promise<void>, after?: () => void) => {
    setBusy(true);
    setError(null);
    try { await work(); sync.soon(); after?.(); } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
    await changed();
    setBusy(false);
  };
  const edit = (s: Slept | null) => {
    setError(null);
    // A forgotten wake-up starts from the morning after, for Dan to put in the time.
    const on = s ? dayKey(s.to ?? Math.min(now, s.from + 8 * 3_600_000)) : today;
    setForm({ id: s?.id ?? null, on, from: s ? timeOfDay(s.from) : "", to: s?.to ? timeOfDay(s.to) : "" });
  };
  const show = (s?: Slept) => { setForm(null); if (s) edit(s); else setError(null); dialog.current?.showModal(); };
  const save = (f: Form) => run(async () => {
    const [from, to] = [parseClock(f.from), parseClock(f.to)];
    if (from === null || to === null || !f.on) throw new Error("Put in both times.");
    if (from === to) throw new Error("The two times are the same.");
    await saveSleep(db, f.id, sleepTimes(f.on, from, to));
  }, () => setForm(null));

  const recent = health.log.slice(-RECENT).reverse();
  const isToday = last?.on === today;
  return (
    <section className="panel sleep-bar" aria-labelledby="sleep-title">
      <span className="ss-icon"><Icon name="sleep" /></span>
      <div className="grow">
        <h2 id="sleep-title">Sleep</h2>
        <strong data-testid="sleep-now">{open ? (forgot ? "When did you wake up?" : `Asleep since ${timeOfDay(open.from)}`) : last ? `${duration(last.ms)} ${last.bedOnly ? "in bed" : "asleep"}` : "No sleep logged yet"}</strong>
        <p>{open ? (forgot ? `You tapped Going to sleep on ${shortDay(open.from)} at ${timeOfDay(open.from)}.` : "Tap when you wake up.")
          : last ? `${isToday ? "Last night" : shortDay(last.spans.at(-1)!.to)} · ${timeOfDay(last.spans[0]!.from)} – ${timeOfDay(last.spans.at(-1)!.to)}` : "Tap when you go to sleep, and again when you wake up."}</p>
        {error && !dialog.current?.open && <p className="error" role="alert">{error}</p>}
      </div>
      <div className="row">
        {!open ? <button disabled={busy} onClick={() => void run(() => fallAsleep(db))}>Going to sleep</button>
          : forgot ? <button className="primary" onClick={() => show(open)}>Set wake time</button>
            : <button className="primary" disabled={busy} onClick={() => void run(() => wakeUp(db))}>I’m awake</button>}
        <button onClick={() => show()}>Edit sleep</button>
      </div>
      <dialog className="quick-editor sleep-editor" ref={dialog} aria-label="Edit sleep">
        <h2>{form ? (form.id ? "Correct this sleep" : "Add a sleep") : "Your sleep"}</h2>
        {form ? (
          <form onSubmit={(e) => { e.preventDefault(); void save(form); }}>
            <label>Day you woke up<input type="date" required max={today} value={form.on} onChange={(e) => setForm({ ...form, on: e.target.value })} /></label>
            <div className="sleep-times">
              <label>Fell asleep<input type="time" required value={form.from} onChange={(e) => setForm({ ...form, from: e.target.value })} /></label>
              <label>Woke up<input type="time" required value={form.to} onChange={(e) => setForm({ ...form, to: e.target.value })} /></label>
            </div>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="row">
              <button className="primary" disabled={busy}>Save</button>
              <button type="button" onClick={() => { setForm(null); setError(null); }}>Back</button>
              {form.id && <button type="button" className="danger" disabled={busy} onClick={() => void run(() => deleteSleep(db, form.id!), () => setForm(null))}>Delete</button>}
            </div>
          </form>
        ) : (
          <>
            {recent.length === 0 ? <p>Nothing logged yet.</p> : (
              <ul>
                {recent.map((s) => (
                  <li key={s.id}>
                    <span><strong>{shortDay(s.to ?? s.from)}</strong><small>{timeOfDay(s.from)} – {s.to ? `${timeOfDay(s.to)} · ${duration(s.to - s.from)}` : "still asleep"}</small></span>
                    <button aria-label={`Edit ${shortDay(s.to ?? s.from)} ${timeOfDay(s.from)}`} onClick={() => edit(s)}>Edit</button>
                  </li>
                ))}
              </ul>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            <div className="row">
              <button className="primary" onClick={() => edit(null)}>Add a sleep</button>
              <button onClick={() => dialog.current?.close()}>Close</button>
            </div>
          </>
        )}
      </dialog>
    </section>
  );
}
