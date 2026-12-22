/** The app's side of the Google connection: Calendar (D-052) and the revision Sheet (D-064). Calls go through our Worker. */
import type { SheetEdit, SyncRow } from "../../shared/src/academy/sheet-sync";

export interface GoogleStatus { configured: boolean; connected: boolean; account: string | null }
export interface CalEvent {
  calendarId: string; id: string; title: string; start: number; end: number; allDay: boolean; blockId: string | null;
  /** Guests on an event Dan organised: deleting it cancels it for them too. */
  guests?: number;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { credentials: "same-origin", ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? `Google request failed (${res.status})`);
  return data;
}

export const googleStatus = () => api<GoogleStatus>("/api/google/status");
export async function connectGoogle(back: "chronos" | "academy" = "chronos"): Promise<void> {
  const { url } = await api<{ url: string }>("/api/google/connect", { method: "POST", body: JSON.stringify({ back }) });
  location.assign(url);
}
export const disconnectGoogle = () => api<{ ok: true }>("/api/google/disconnect", { method: "POST" });
export const listEvents = async (from: number, to: number) => (await api<{ events: CalEvent[] }>(`/api/google/events?from=${from}&to=${to}`)).events;
export const addEvent = (e: { blockId: string; title: string; start: number; end: number }) =>
  api<{ calendarId: string; id: string }>("/api/google/events", { method: "POST", body: JSON.stringify(e) });
export const deleteEvent = (e: { calendarId: string; eventId: string } | { blockId: string }) =>
  // keepalive: a delete still goes out if Entelechy is closed as it is sent.
  api<{ ok: true }>("/api/google/events/delete", { method: "POST", keepalive: true, body: JSON.stringify(e) });

/** Words for the result Google's sign-in sends back in the address. */
export const CONNECT_RESULT: Record<string, string> = {
  connected: "Google Calendar connected.",
  cancelled: "Google sign-in was cancelled.",
  expired: "That sign-in link expired. Press Connect Google again.",
  failed: "Google sign-in failed. Try again.",
  "no-calendar": "Google did not give calendar access. Connect again and tick the calendar box.",
  "no-sheets": "Google did not give access to Sheets. Sign in again and tick the Google Sheets box.",
  "not-set-up": "Google is not set up on the server yet.",
};
export const updateEvent = (e: ({ calendarId: string; eventId: string } | { blockId: string }) & { start: number; end: number; title?: string }) =>
  api<{ ok: true }>("/api/google/events/update", { method: "POST", body: JSON.stringify(e) });
export interface MirrorResult { connected: boolean; added: number; updated: number; deleted: number; pending: number; failed: { blockId: string; problem: string }[] }
/** Asks the Worker to bring Google Calendar in line with the synced blocks (D-052). Push first. */
export const mirrorGoogle = () => api<MirrorResult>("/api/google/mirror", { method: "POST" });

export interface SheetStatus {
  configured: boolean; connected: boolean; allowed: boolean;
  sheet: { title: string; url: string; lastOk: number | null; problem: string | null; skipped: string[] } | null;
}
export interface SheetResult { ran: boolean; ticked: number; removed: number; written: number }
export const sheetStatus = () => api<SheetStatus>("/api/google/sheet");
export const linkSheet = (url: string) => api<SheetResult>("/api/google/sheet/link", { method: "POST", body: JSON.stringify({ url }) });
export const syncSheet = () => api<SheetResult>("/api/google/sheet/sync", { method: "POST" });
export const unlinkSheet = () => api<{ ok: true }>("/api/google/sheet/unlink", { method: "POST" });
export type TableRow = Pick<SyncRow, "key" | "subject" | "section" | "ref" | "title" | "date" | "count" | "difficulty" | "notes">;
export interface SheetTable { rows: TableRow[]; url: string; ticked: number; removed: number }
/** Reads the Sheet for Academy's Sheet view, syncing on the way (D-069). */
export const sheetTable = () => api<SheetTable>("/api/google/sheet/table");
export const editSheet = (edit: SheetEdit) => api<SheetTable>("/api/google/sheet/edit", { method: "POST", body: JSON.stringify(edit) });
