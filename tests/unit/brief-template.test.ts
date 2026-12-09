import { describe, expect, it } from "vitest";
import { templateBrief, type BriefFacts } from "@/lib/brief-template";

const base: BriefFacts = {
  period: "morning",
  schedule: [{ time: "9:00 AM", title: "Stand-up", interview: false }, { time: "10:30 AM", title: "Phone screen: Benevity", interview: true }],
  emailsNeedingReply: [{ from: "Sam", subject: "Confirm" }, { from: "Jordan", subject: "Invoice" }],
  overdueTasks: ["Send invoice"],
  dueTasks: ["Prep STAR stories"],
  doneToday: [],
  jobSearch: { appliedToday: 1, appliedThisWeek: 7, weeklyGoal: 10 },
  keyDates: [{ label: "PGWP expiry", daysLeft: 60 }],
};

describe("templateBrief", () => {
  it("leads with the interview and covers replies, calendar, tasks, job search and deadlines", () => {
    const t = templateBrief(base).split("\n");
    expect(t[0]).toBe("Big one first: Phone screen: Benevity is at 10:30 AM today.");
    expect(t).toContain("- Reply to Sam and Jordan.");
    expect(t).toContain("- Calendar today: Stand-up at 9:00 AM.");
    expect(t).toContain("- Due: Send invoice (overdue) and Prep STAR stories.");
    expect(t).toContain("- Job search: 7 of 10 applications this week. 3 more to reach your goal.");
    expect(t).toContain("- Heads up: PGWP expiry in 60 days.");
  });

  it("talks about tomorrow in the evening and celebrates a reached goal", () => {
    const t = templateBrief({ ...base, period: "evening", doneToday: ["Call mom"], jobSearch: { appliedToday: 2, appliedThisWeek: 10, weeklyGoal: 10 } });
    expect(t).toContain("at 10:30 AM tomorrow");
    expect(t).toContain("- Done today: Call mom.");
    expect(t).toContain("Goal reached!");
  });

  it("falls back to overdue work, then a calm opener", () => {
    expect(templateBrief({ ...base, schedule: [] })).toMatch(/^First up: Send invoice is overdue\./);
    expect(templateBrief({ ...base, schedule: [], overdueTasks: [] })).toMatch(/^A calm one/);
  });
});
