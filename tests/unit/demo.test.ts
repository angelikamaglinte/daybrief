import { describe, expect, it } from "vitest";
import { demoEvents, demoMails, demoSeed } from "@/lib/demo";
import { needsAttention } from "@/lib/google-parse";

describe("demo data", () => {
  const today = "2026-12-09";
  const s = demoSeed("demo_test", today);

  it("tags every row with the demo owner", () => {
    for (const rows of [s.tasks, s.apps, s.pathways, s.roles, s.keyDates, s.work]) {
      expect(rows.every((r) => r.ownerId === "demo_test")).toBe(true);
    }
  });

  it("never logs applications in the future and fills several weeks", () => {
    expect(s.apps.every((a) => a.appliedOn <= today)).toBe(true);
    expect(new Set(s.apps.map((a) => a.appliedOn.slice(0, 7))).size).toBeGreaterThan(1);
  });

  it("shows interviews today and tomorrow, and filters the automated email", () => {
    const ev = demoEvents(today);
    expect(ev.some((e) => e.day === today && e.interview)).toBe(true);
    expect(ev.some((e) => e.day === "2026-12-10" && e.interview)).toBe(true);
    expect(needsAttention(demoMails())).toHaveLength(4);
  });
});
