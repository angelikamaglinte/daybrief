// The Fantastic.jobs side of the job search: mapping a job, the planned searches and the credit budget.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/groq", () => ({ groqEnabled: () => false, groqChat: async () => "{}" }));

const { fromFantastic, jobsPerRun, plannedQueries, titleQuery } = await import("@/lib/routines/job-search");
const { parseProfile } = await import("@/lib/routines/profile");
const { toLead } = await import("@/lib/routines/leads");

const profile = parseProfile("");
const base = { id: 42, title: "Software Developer", organization: "Northwind Energy", url: "https://example.com/42", date_posted: "2026-12-09T10:00:00" };

describe("fromFantastic", () => {
  it("turns hourly CAD pay into a yearly salary and reads the work arrangement", () => {
    const p = fromFantastic({ ...base, ai_salary_currency: "CAD", ai_salary_min_value: 40, ai_salary_max_value: 50, ai_salary_unit_text: "HOUR", ai_work_arrangement: "Hybrid", locations_normalized: ["Calgary, Alberta, Canada"] });
    expect(p).toMatchObject({ id: "fj:42", salaryMin: 83200, salaryMax: 104000, arrangement: "Hybrid", location: "Calgary, Alberta, Canada", created: "2026-12-09T10:00:00" });
  });
  it("treats a salary in another currency as not listed", () => {
    const p = fromFantastic({ ...base, ai_salary_currency: "USD", ai_salary_value: 120000, ai_salary_unit_text: "YEAR" });
    expect([p.salaryMin, p.salaryMax]).toEqual([null, null]);
  });
  it("uses the source's agency flag, expiry date and employment type", () => {
    const p = fromFantastic({ ...base, organization: "Acme Talent", org_linkedin_recruitment_agency_derived: false, date_valid_through: "2026-12-31T00:00:00", ai_employment_type: ["TEMPORARY"] });
    const l = toLead(p, profile);
    expect(l).toMatchObject({ agency: false, closesOn: "2026-12-31", employment: "Contract" });
  });
  it("skips independent-contractor roles and remote jobs locked to another province", () => {
    expect(toLead(fromFantastic({ ...base, ai_employment_type: ["CONTRACTOR"] }), profile)).toEqual({ skip: "contractor" });
    const locked = fromFantastic({ ...base, ai_work_arrangement: "Remote Solely", ai_remote_location_normalized: ["Ontario, Canada"] }, true, "Alberta");
    expect(toLead(locked, profile)).toEqual({ skip: "notRemote" });
    const open = fromFantastic({ ...base, ai_work_arrangement: "Remote OK", ai_remote_location_normalized: ["Canada"] }, true, "Alberta");
    expect(toLead(open, profile)).toMatchObject({ arrangement: "Remote" });
  });
  it("drops links that aren't https", () => {
    expect(fromFantastic({ ...base, url: "javascript:alert(1)" }).url).toBe("");
  });
});

describe("planned searches", () => {
  it("builds one Boolean title query with quoted phrases and no stray operators", () => {
    const q = titleQuery({ ...profile, groups: [{ name: "Dev", tier: 1, titles: [".NET Developer", "QA (Manual) Analyst", "SDET"] }] });
    expect(q).toBe("'net developer' | 'qa manual analyst' | sdet");
  });
  it("searches the province on LinkedIn and career pages, and remote Canada for priorities 1–2", () => {
    const qs = plannedQueries(profile);
    expect(qs.map((q) => [q.endpoint, q.remote])).toEqual([["active-jb", false], ["active-ats", false], ["active-jb", true]]);
    expect(qs.reduce((n, q) => n + q.share, 0)).toBeCloseTo(1);
    const tier3 = profile.groups.find((g) => g.tier === 3)!.titles[0].toLowerCase();
    expect(qs[2].params.title_advanced).not.toContain(tier3);
    expect(plannedQueries({ ...profile, remoteCanada: false })).toHaveLength(2);
  });
});

describe("credit budget", () => {
  it("spreads the credits left over the search days until they renew", () => {
    // 14 days left is about 12 search days: 120 credits gives 10 a run.
    expect(jobsPerRun({ jobsRemaining: 120, jobsLimit: 500, requestsRemaining: 80, resetsOn: "2026-12-24", checkedOn: "2026-12-10" }, "2026-12-10")).toBe(10);
    expect(jobsPerRun({ jobsRemaining: 2, jobsLimit: 500, requestsRemaining: 80, resetsOn: "2026-12-24", checkedOn: "2026-12-10" }, "2026-12-10")).toBe(0);
  });
  it("starts with a small default, and again once the credits have renewed", () => {
    expect(jobsPerRun(null, "2026-12-10")).toBe(18);
    expect(jobsPerRun({ jobsRemaining: 0, jobsLimit: 500, requestsRemaining: 0, resetsOn: "2026-12-05", checkedOn: "2026-12-01" }, "2026-12-10")).toBe(18);
  });
});
