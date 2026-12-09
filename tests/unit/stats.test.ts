import { describe, expect, it } from "vitest";
import type { JobApplication, WorkPeriod } from "@prisma/client";
import { cecHours, CEC_TARGET, jobStats } from "@/lib/stats";

const app = (appliedOn: string, extra: Partial<JobApplication> = {}): JobApplication => ({
  id: appliedOn + Math.random(), ownerId: "o", company: "Co", role: "Dev", appliedOn, source: "LinkedIn",
  status: "Applied", prEligible: false, noc: null, link: null, notes: null, gmailId: null, createdAt: new Date(), ...extra,
});

const work = (extra: Partial<WorkPeriod>): WorkPeriod => ({
  id: String(Math.random()), ownerId: "o", employer: "E", role: "R", teer: "1", start: "2026-01-01", end: null,
  hoursPerWeek: 40, selfEmployed: false, student: false, createdAt: new Date(), ...extra,
});

describe("jobStats", () => {
  const today = "2026-12-09"; // Wednesday
  const apps = [
    app("2026-12-09", { status: "Screening", prEligible: true }),
    app("2026-12-09"),
    app("2026-12-07", { source: "Indeed" }),
    app("2026-12-06", { status: "Interview" }), // last Sunday: previous week
    app("2026-10-01", { status: "Rejected" }),
  ];
  const s = jobStats(apps, today);

  it("counts today, this week (Mon–Sun) and the last 30 days", () => {
    expect(s.today).toBe(2);
    expect(s.thisWeek).toBe(3);
    expect(s.last30).toBe(4);
    expect(s.total).toBe(5);
  });

  it("builds a Monday-first week and 8 weekly buckets ending this week", () => {
    expect(s.week.map((d) => d.count)).toEqual([1, 0, 2, 0, 0, 0, 0]);
    expect(s.weeks).toHaveLength(8);
    expect(s.weeks[7]).toEqual({ start: "2026-12-07", count: 3 });
    expect(s.weeks[6].count).toBe(1);
  });

  it("computes response rate and PR share", () => {
    expect(s.responseRate).toBe(40); // screening + interview out of 5
    expect(s.prShare).toBe(20);
    expect(s.bySource[0]).toEqual({ label: "LinkedIn", count: 4 });
  });

  it("handles no applications", () => {
    const e = jobStats([], today);
    expect(e.responseRate).toBe(0);
    expect(e.thisWeek).toBe(0);
  });
});

describe("cecHours (Canadian Experience Class)", () => {
  const today = "2026-12-09";

  it("caps each week at 30 hours", () => {
    const r = cecHours([work({ start: "2026-12-03", hoursPerWeek: 40 })], today);
    expect(r.total).toBe(30); // 7 days = 1 week × 30h
  });

  it("excludes self-employment, student work and TEER 4–5", () => {
    const r = cecHours([
      work({ start: "2026-01-01", selfEmployed: true }),
      work({ start: "2026-01-01", student: true }),
      work({ start: "2026-01-01", teer: "5" }),
    ], today);
    expect(r.total).toBe(0);
    expect(r.rows.every((x) => !x.qualifies)).toBe(true);
    expect(r.eta).toBeNull();
  });

  it("only counts the last 3 years", () => {
    const r = cecHours([work({ start: "2019-01-01", end: "2022-01-01" })], today);
    expect(r.total).toBe(0);
  });

  it("projects when 1,560 hours will be reached at the current pace", () => {
    const r = cecHours([work({ start: "2026-06-01", hoursPerWeek: 37.5 })], today);
    expect(r.total).toBeGreaterThan(0);
    expect(r.remaining).toBe(CEC_TARGET - r.total);
    expect(r.eta && r.eta > today).toBe(true);
  });

  it("reports done once the target is met", () => {
    const r = cecHours([work({ start: "2025-01-01", end: "2026-06-01" })], today);
    expect(r.remaining).toBe(0);
    expect(r.pct).toBe(100);
    expect(r.eta).toBe(today);
  });
});
