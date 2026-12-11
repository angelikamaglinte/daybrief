import { describe, expect, it } from "vitest";
import { nowState, span } from "@/lib/schedule-now";
import type { CalEvent } from "@/lib/google-parse";

const ev = (id: string, start: string, end: string, allDay = false): CalEvent => ({
  id, title: id, day: "2026-12-11", start: `2026-12-11T${start}:00-07:00`, end: `2026-12-11T${end}:00-07:00`, allDay, interview: false,
});
const at = (hhmm: string) => Date.parse(`2026-12-11T${hhmm}:00-07:00`);
const events = [ev("holiday", "00:00", "23:59", true), ev("routine", "08:00", "09:00"), ev("standup", "09:00", "09:15"), ev("gym", "18:00", "19:00")];

describe("live now on the schedule", () => {
  it("highlights the event happening now", () => {
    expect([...nowState(events, at("08:20")).live]).toEqual(["routine"]);
    expect(nowState(events, at("08:20")).next).toBeNull();
  });
  it("moves on when the next one starts (the end time belongs to the next event)", () => {
    expect([...nowState(events, at("09:00")).live]).toEqual(["standup"]);
  });
  it("points at the next event between items, and at nothing after the last", () => {
    expect(nowState(events, at("12:00"))).toMatchObject({ next: "gym" });
    expect(nowState(events, at("12:00")).live.size).toBe(0);
    expect(nowState(events, at("20:00"))).toMatchObject({ next: null });
  });
  it("never treats all-day events as now", () => {
    expect(nowState(events, at("12:00")).live.has("holiday")).toBe(false);
  });
  it("says how long is left in plain words", () => {
    expect(span(25 * 60_000)).toBe("25 min");
    expect(span(70 * 60_000)).toBe("1 h 10 min");
    expect(span(120 * 60_000)).toBe("2 h");
    expect(span(10_000)).toBe("1 min");
  });
});
