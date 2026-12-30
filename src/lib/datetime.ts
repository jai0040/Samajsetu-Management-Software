import type { Locale } from "@/types";
/** The Samaj operates in India (no DST): <input type="datetime-local"> values are interpreted as IST (+05:30). */
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const INPUT_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export function istInputToIso(v: string): string | null {
  if (!INPUT_RE.test(v)) return null;
  const d = new Date(`${v}:00+05:30`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
export function isoToIstInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : new Date(t + IST_OFFSET_MS).toISOString().slice(0, 16);
}
const loc = (l: Locale) => (l === "gu" ? "gu-IN" : "en-IN");
export const formatDateTime = (iso: string | null | undefined, l: Locale) =>
  iso ? new Intl.DateTimeFormat(loc(l), { day: "2-digit", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso)) : "—";
export const formatDay = (iso: string, l: Locale) =>
  new Intl.DateTimeFormat(loc(l), { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(iso));
export const formatTime = (iso: string, l: Locale) =>
  new Intl.DateTimeFormat(loc(l), { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(iso));
/** Start of the given IST calendar day as an ISO instant (used for date-range filters). */
export function istDayStartIso(ymd: string): string | null { return /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? istInputToIso(`${ymd}T00:00`) : null; }
export function istDayEndIso(ymd: string): string | null { return /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? istInputToIso(`${ymd}T23:59`) : null; }
/** Today's calendar date in IST as YYYY-MM-DD (mirrors the database's today_ist()). */
export const istToday = (now = Date.now()) => new Date(now + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
