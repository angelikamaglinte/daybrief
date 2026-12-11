import { describe, expect, it } from "vitest";
import { lastDays, streakOf } from "@/lib/streaks";
import { addDays } from "@/lib/time";

// 2026-12-11 is a Friday.
const today = "2026-12-11";
const back = (...n: number[]) => n.map((k) => addDays(today, -k));

describe("streaks", () => {
  it("counts days in a row up to today", () => {
    expect(streakOf(back(0, 1, 2), today)).toMatchObject({ current: 3, doneToday: true, best: 3 });
  });
  it("keeps yesterday's streak alive while today isn't done yet", () => {
    expect(streakOf(back(1, 2, 3, 4), today)).toMatchObject({ current: 4, doneToday: false });
  });
  it("breaks after a missed day, but remembers the best run", () => {
    const s = streakOf(back(0, 1, 3, 4, 5, 6, 7), today);
    expect(s.current).toBe(2);
    expect(s.best).toBe(5);
  });
  it("is zero when the last time was two days ago", () => {
    expect(streakOf(back(2, 3), today).current).toBe(0);
  });
  it("lets weekends pass without breaking it when weekends are off", () => {
    // Mon–Fri this week and Thu–Fri last week, nothing on the weekend in between.
    const days = back(0, 1, 2, 3, 4, 7, 8);
    expect(streakOf(days, today).current).toBe(5);
    expect(streakOf(days, today, true).current).toBe(7);
    // On Monday with Friday done and the weekend off, the streak is still alive.
    expect(streakOf(["2026-12-11"], "2026-12-14", true).current).toBe(1);
    expect(streakOf(["2026-12-11"], "2026-12-14", false).current).toBe(0);
  });
  it("still counts a weekend day that was done", () => {
    expect(streakOf(["2026-12-11", "2026-12-12"], "2026-12-14", true).current).toBe(2);
  });
  it("ignores future days and duplicates", () => {
    expect(streakOf([today, today, addDays(today, 1)], today)).toMatchObject({ current: 1, total: 1 });
  });
  it("lists the last 7 days oldest first", () => {
    const w = lastDays(back(0, 2), today);
    expect(w).toHaveLength(7);
    expect(w.at(-1)).toEqual({ day: today, done: true });
    expect(w.map((d) => d.done)).toEqual([false, false, false, false, true, false, true]);
  });
});
