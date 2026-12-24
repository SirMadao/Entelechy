import { british } from "./format";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { dayKey } from "../../../shared/src/day";
import { londonInstant } from "../../../shared/src/chronos";
import { sync } from "../state";

export function Form({ title, children, close, save }: {
  title: string; children: ReactNode; close: () => void; save: (data: FormData) => Promise<unknown>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} aria-label={title} onCancel={e => { e.preventDefault(); if (!busy) close(); }}>
    <form onSubmit={async e => {
      e.preventDefault();
      if (busy) return;
      setBusy(true);
      try { await save(new FormData(e.currentTarget)); sync.soon(); close(); }
      catch (err) { setError(err instanceof Error ? err.message : "Could not save."); setBusy(false); }
    }}>
      <h2>{title}</h2>
      {children}
      {error && <p role="alert" className="error">{error}</p>}
      <footer><button type="button" disabled={busy} onClick={close}>Cancel</button>
        <button className="primary" disabled={busy}>Save</button></footer>
    </form>
  </dialog>;
}

export function Remove({ action, label }: { action: () => Promise<unknown>; label: string }) {
  const [error, setError] = useState(false);
  return <><button type="button" className="ath-delete" onClick={async () => {
    if (!window.confirm(label + "?")) return;
    try { await action(); sync.soon(); } catch { setError(true); }
  }}>{label}</button>{error && <span role="alert">Could not remove. Try again.</span>}</>;
}

export const field = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
export function optional(data: FormData, key: string, numeric = false) {
  const value = field(data, key);
  return value ? { [key]: numeric ? Number(value) : value } : {};
}
export const today = () => dayKey(Date.now());
export const dated = (at: number) => british(new Date(at), { day:"numeric", month:"short", year:"numeric", timeZone:"Europe/London" });
export function Day({ at, on }: { at?: number | undefined; on?: string | undefined }) {
  return <label>Date<input name="day" type="date" required max={today()} defaultValue={on ?? dayKey(at ?? Date.now())} /></label>;
}
export function stamp(data: FormData, original?: number) {
  const day = field(data, "day");
  if (original && day === dayKey(original)) return original;
  return day === today() ? Date.now() : londonInstant(day, 720);
}
export function Num({ name, label, value, min = 0, max = 100000, required = false, step = 1 }: {
  name: string; label: string; value?: number | undefined; min?: number; max?: number; required?: boolean; step?: number | "any";
}) {
  return <label>{label}<input name={name} defaultValue={value} type="number" inputMode={step === 1 ? "numeric" : "decimal"}
    required={required} min={min} max={max} step={step} /></label>;
}
