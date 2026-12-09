import { describe, expect, it } from "vitest";
import { addDays, addMonths, currentPeriod, diffDays, dow, offsetFor, relDay, startOfDay, todayStr, weekStart } from "@/lib/time";

describe("date helpers (local YYYY-MM-DD strings)", () => {
  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("clamps month math to the last day of the month", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2028-01-31", 1)).toBe("2028-02-29");
    expect(addMonths("2026-11-15", 2)).toBe("2027-01-15");
  });

  it("finds Monday as the start of the week", () => {
    expect(dow("2026-12-09")).toBe(3);
    expect(weekStart("2026-12-09")).toBe("2026-12-07");
    expect(weekStart("2026-12-13")).toBe("2026-12-07");
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
  });

  it("counts days between dates", () => {
    expect(diffDays("2026-12-09", "2027-01-09")).toBe(31);
    expect(diffDays("2026-12-09", "2026-12-01")).toBe(-8);
  });

  it("builds local midnight in the configured time zone", () => {
    // Offsets come from the runtime's time-zone data, so don't hard-code them.
    for (const d of ["2026-01-15", "2026-07-01", "2026-12-09"]) {
      expect(offsetFor(d)).toMatch(/^[+-]\d{2}:\d{2}$/);
      expect(startOfDay(d)).toBe(`${d}T00:00:00${offsetFor(d)}`);
      expect(todayStr(new Date(startOfDay(d)))).toBe(d);
      expect(todayStr(new Date(new Date(startOfDay(d)).getTime() - 1000))).toBe(addDays(d, -1));
    }
    // 03:00 UTC on Dec 10 is still Dec 9 in Calgary.
    expect(todayStr(new Date("2026-12-10T03:00:00Z"))).toBe("2026-12-09");
  });

  it("picks the brief for the hour", () => {
    expect(currentPeriod(6)).toBe("morning");
    expect(currentPeriod(12)).toBe("afternoon");
    expect(currentPeriod(16)).toBe("afternoon");
    expect(currentPeriod(17)).toBe("evening");
  });

  it("describes dates relative to today", () => {
    const t = "2026-12-09";
    expect(relDay(t, t)).toBe("Today");
    expect(relDay("2026-12-10", t)).toBe("Tomorrow");
    expect(relDay("2026-12-08", t)).toBe("Yesterday");
    expect(relDay("2026-12-05", t)).toBe("4 days ago");
    expect(relDay("2026-12-12", t)).toBe("Saturday");
  });
});
