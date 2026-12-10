import { describe, expect, it } from "vitest";
import { describeDays, fmtClock, isDue, parseDays } from "@/lib/routines/schedule";

const r = { enabled: true, days: "1,2,3,4,5,6", time: "08:00", lastRunOn: null as string | null };

describe("routine schedule", () => {
  it("is due once its time has passed on one of its days", () => {
    expect(isDue(r, "2026-12-10", 4, "07:59")).toBe(false);
    expect(isDue(r, "2026-12-10", 4, "08:00")).toBe(true);
    expect(isDue(r, "2026-12-10", 4, "15:30")).toBe(true); // a missed tick runs later that day
  });
  it("runs once a day, not on other days, and not when turned off", () => {
    expect(isDue({ ...r, lastRunOn: "2026-12-10" }, "2026-12-10", 4, "09:00")).toBe(false);
    expect(isDue({ ...r, lastRunOn: "2026-12-09" }, "2026-12-10", 4, "09:00")).toBe(true);
    expect(isDue(r, "2026-12-13", 0, "09:00")).toBe(false); // Sunday
    expect(isDue({ ...r, enabled: false }, "2026-12-10", 4, "09:00")).toBe(false);
  });
  it("describes days and times the way people say them", () => {
    expect(describeDays([1, 2, 3, 4, 5, 6])).toBe("Mon–Sat");
    expect(describeDays([0, 1, 6])).toBe("Mon, Sat, Sun");
    expect(describeDays([0])).toBe("Sun");
    expect(describeDays([0, 1, 2, 3, 4, 5, 6])).toBe("Every day");
    expect(fmtClock("08:00")).toBe("8:00 AM");
    expect(fmtClock("13:05")).toBe("1:05 PM");
    expect(fmtClock("00:30")).toBe("12:30 AM");
    expect(parseDays("6,0,1,9,x,1")).toEqual([0, 1, 6]);
  });
});
