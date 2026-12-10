// All "dates" in the app are YYYY-MM-DD strings in your own time zone.
export const TZ = process.env.TIME_ZONE || "America/Edmonton";

function parts(d: Date) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  });
  const o: Record<string, string> = {};
  for (const p of f.formatToParts(d)) o[p.type] = p.value;
  return o;
}

const ymd = (s: string) => s.split("-").map(Number) as [number, number, number];
const fromUTC = (t: Date) => t.toISOString().slice(0, 10);

export function todayStr(d = new Date()) {
  const p = parts(d);
  return `${p.year}-${p.month}-${p.day}`;
}
/** "HH:MM" now, in your time zone. */
export function clockNow(d = new Date()) {
  const p = parts(d);
  return `${p.hour}:${p.minute}`;
}
export function hourNow() {
  return Number(parts(new Date()).hour);
}
export function addDays(s: string, n: number) {
  const [y, m, d] = ymd(s);
  return fromUTC(new Date(Date.UTC(y, m - 1, d + n)));
}
export function addMonths(s: string, n: number) {
  const [y, m, d] = ymd(s);
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return fromUTC(new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))));
}
export function dow(s: string) {
  const [y, m, d] = ymd(s);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}
export function weekStart(s: string) {
  return addDays(s, -((dow(s) + 6) % 7));
}
export function diffDays(a: string, b: string) {
  const [y1, m1, d1] = ymd(a);
  const [y2, m2, d2] = ymd(b);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 864e5);
}
export function offsetFor(s: string) {
  const [y, m, d] = ymd(s);
  const f = new Intl.DateTimeFormat("en-US", { timeZone: TZ, timeZoneName: "longOffset" });
  const name = f.formatToParts(new Date(Date.UTC(y, m - 1, d, 12))).find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const mm = name.match(/GMT([+-]\d{2}):?(\d{2})?/);
  return mm ? `${mm[1]}:${mm[2] ?? "00"}` : "+00:00";
}
export function startOfDay(s: string) {
  return `${s}T00:00:00${offsetFor(s)}`;
}
export function fmtDate(s: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }) {
  const [y, m, d] = ymd(s);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("en-CA", { timeZone: "UTC", ...opts });
}
export function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
}
export type Period = "morning" | "afternoon" | "evening";
export function currentPeriod(h = hourNow()): Period {
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}
export function relDay(s: string, today = todayStr()) {
  const n = diffDays(today, s);
  if (n === 0) return "Today";
  if (n === 1) return "Tomorrow";
  if (n === -1) return "Yesterday";
  if (n < 0) return `${-n} days ago`;
  if (n < 7) return fmtDate(s, { weekday: "long" });
  return fmtDate(s);
}

/** relDay for the middle of a sentence: "today", "yesterday", "3 days ago", but "Friday" keeps its capital. */
export function relDayInline(s: string, today = todayStr()) {
  const r = relDay(s, today);
  return /^(Today|Tomorrow|Yesterday)$|days ago$/.test(r) ? r.toLowerCase() : r;
}
