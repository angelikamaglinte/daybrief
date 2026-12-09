import { describe, expect, it } from "vitest";
import { advanceRepeating, nextDue } from "@/lib/tasks";

describe("repeating tasks", () => {
  it("moves to the next occurrence", () => {
    expect(nextDue("2026-12-11", "weekly")).toBe("2026-12-18");
    expect(nextDue("2026-12-11", "biweekly")).toBe("2026-12-25");
    expect(nextDue("2026-12-01", "monthly")).toBe("2027-01-01");
    expect(nextDue("2026-12-01", "none")).toBe("2026-12-01");
  });

  it("completing an on-time weekly timesheet schedules next week", () => {
    expect(advanceRepeating("2026-12-11", "weekly", "2026-12-11")).toBe("2026-12-18");
  });

  it("an overdue repeating task skips ahead past today, not into the past", () => {
    // Timesheet due Nov 20, ticked off on Dec 9: next one is Dec 11, not Nov 27.
    expect(advanceRepeating("2026-11-20", "weekly", "2026-12-09")).toBe("2026-12-11");
    expect(advanceRepeating("2026-10-01", "monthly", "2026-12-09")).toBe("2027-01-01");
  });

  it("a repeating task with no date starts from today", () => {
    expect(advanceRepeating(null, "weekly", "2026-12-09")).toBe("2026-12-16");
  });

  it("one-off tasks keep their date", () => {
    expect(advanceRepeating("2026-12-01", "none", "2026-12-09")).toBe("2026-12-01");
  });
});
