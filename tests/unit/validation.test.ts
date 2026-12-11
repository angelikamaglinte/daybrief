import { describe, expect, it } from "vitest";
import { applicationSchema, prExportSchema, taskSchema, workSchema } from "@/lib/validation";

describe("form validation", () => {
  const valid = { company: "Benevity", role: "Frontend Developer", appliedOn: "2026-12-09", source: "LinkedIn", status: "Applied", noc: "", link: "", notes: "", gmailId: "" };

  it("accepts a normal application and normalizes blanks", () => {
    const r = applicationSchema.parse({ ...valid, prEligible: "on" });
    expect(r).toMatchObject({ prEligible: true, noc: null, link: null, notes: null });
  });

  it("rejects non-https links, bad NOC codes and missing fields", () => {
    expect(applicationSchema.safeParse({ ...valid, link: "http://x.com" }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...valid, link: "javascript:alert(1)" }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...valid, noc: "2123" }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...valid, company: "  " }).success).toBe(false);
    expect(applicationSchema.safeParse({ ...valid, appliedOn: "Dec 9" }).success).toBe(false);
  });

  it("falls back to safe defaults for unknown choices", () => {
    expect(applicationSchema.parse({ ...valid, source: "Telegram", status: "Hired?" })).toMatchObject({ source: "Other", status: "Applied" });
    expect(taskSchema.parse({ title: "x", category: "??", due: "", repeat: "hourly", notes: "" })).toMatchObject({ category: "Personal", repeat: "none", due: null });
  });

  it("treats fields a form leaves out as blank, but still requires required ones", () => {
    expect(taskSchema.parse({ title: "Email accountant" })).toMatchObject({ notes: null, due: null, repeat: "none" });
    expect(taskSchema.safeParse({}).success).toBe(false);
  });

  it("bounds work hours", () => {
    expect(workSchema.parse({ employer: "E", role: "", teer: "9", start: "2026-01-01", end: "", hoursPerWeek: "500" })).toMatchObject({ teer: "1", hoursPerWeek: 40, end: null });
  });

  it("parses a PR agent export and ignores extra fields", () => {
    const r = prExportSchema.parse({ roles: [{ title: "Developer", noc: 21232, teer: 1 }], keyDates: [{ label: "PGWP expiry", date: "2027-07-11" }], extra: true });
    expect(r.roles[0]).toMatchObject({ noc: "21232", teer: "1" });
    expect(r.pathways).toEqual([]);
    expect(prExportSchema.safeParse({ keyDates: [{ label: "x", date: "soon" }] }).success).toBe(false);
  });
});

describe("resources, prompts and streaks", async () => {
  const { resourceSchema, promptSchema, habitSchema } = await import("@/lib/validation");
  const { STARTER_RESOURCES, hostOf, sortCategories } = await import("@/lib/resources");
  it("accepts web links and refuses anything else", () => {
    expect(resourceSchema.safeParse({ category: "Dev", title: "Vercel", url: "https://vercel.com" }).success).toBe(true);
    expect(resourceSchema.safeParse({ category: "Dev", title: "Local", url: "http://localhost:3000" }).success).toBe(true);
    expect(resourceSchema.safeParse({ category: "Dev", title: "Bad", url: "javascript:alert(1)" }).success).toBe(false);
    expect(resourceSchema.safeParse({ category: "Dev", title: "Bad", url: "vercel.com" }).success).toBe(false);
  });
  it("has valid starter links, each once", () => {
    for (const r of STARTER_RESOURCES) expect(resourceSchema.safeParse(r).success, r.title).toBe(true);
    expect(new Set(STARTER_RESOURCES.map((r) => r.url)).size).toBe(STARTER_RESOURCES.length);
  });
  it("shows a short host and keeps the starter categories first", () => {
    expect(hostOf("https://www.duolingo.com/learn")).toBe("duolingo.com");
    expect(sortCategories(["Zebra", "Startup apps", "Apps", "French learning"])).toEqual(["French learning", "Startup apps", "Apps", "Zebra"]);
  });
  it("files a prompt without a category under General", () => {
    expect(promptSchema.parse({ title: "T", body: "B" }).category).toBe("General");
    expect(habitSchema.parse({ name: "Read", restWeekends: "on" })).toEqual({ name: "Read", restWeekends: true });
  });
});

describe("topics", async () => {
  const { topicsSchema } = await import("@/lib/validation");
  it("adds one topic per line from a pasted list, without bullets, numbers or repeats", () => {
    const d = topicsSchema.parse({ habitId: "h1", titles: "- Binary search\n2. Sliding window\n\n• Heaps\n[ ] Tries\nHeaps\n" });
    expect(d.titles).toEqual(["Binary search", "Sliding window", "Heaps", "Tries"]);
  });
  it("needs a streak and at least one topic", () => {
    expect(topicsSchema.safeParse({ habitId: "", titles: "Graphs" }).success).toBe(false);
    expect(topicsSchema.safeParse({ habitId: "h1", titles: " \n - \n" }).success).toBe(false);
  });
});
