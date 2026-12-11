import type { CalEvent } from "./google-parse";

const MIN = 60_000;

/** "25 min" or "1 h 10 min". */
export function span(ms: number) {
  const m = Math.max(1, Math.round(ms / MIN));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} h ${m % 60} min` : `${h} h`;
}

/** Where "now" falls: the event happening now, or else the next one today (the now-line goes above it). */
export function nowState(events: CalEvent[], now: number) {
  const timed = events.filter((e) => !e.allDay);
  const live = timed.filter((e) => Date.parse(e.start) <= now && Date.parse(e.end) > now).map((e) => e.id);
  const next = live.length ? null : timed.find((e) => Date.parse(e.start) > now)?.id ?? null;
  return { live: new Set(live), next };
}

