// The JSearch side of the job search: mapping a job, which searches a run makes, and the monthly budget.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/groq", () => ({ groqEnabled: () => false, groqChat: async () => "{}" }));

const { fromJSearch, salaryFromText, allQueries, plannedQueries, currentQuota, searchesPerRun } = await import("@/lib/routines/job-search");
const { parseProfile } = await import("@/lib/routines/profile");
const { toLead } = await import("@/lib/routines/leads");

const profile = parseProfile("");
const base = { job_id: "abc", job_title: "Software Developer", employer_name: "Northwind Energy", job_apply_link: "https://example.com/abc", job_posted_at_datetime_utc: "2026-12-09T10:00:00.000Z", job_city: "Calgary", job_state: "Alberta", job_country: "CA" };

describe("fromJSearch", () => {
  it("turns hourly CAD pay into a yearly salary and reads the place and date", () => {
    const p = fromJSearch({ ...base, job_min_salary: 40, job_max_salary: 50, job_salary_period: "HOUR", job_employment_type: "FULLTIME" });
    expect(p).toMatchObject({ id: "js:abc", salaryMin: 83200, salaryMax: 104000, location: "Calgary, Alberta", created: "2026-12-09T10:00:00.000Z", contractTime: "full_time" });
  });
  it("treats a salary in another currency as not listed", () => {
    const p = fromJSearch({ ...base, job_min_salary: 100000, job_max_salary: 120000, job_salary_currency: "USD" });
    expect([p.salaryMin, p.salaryMax]).toEqual([null, null]);
  });
  it("reads contract roles, expiry dates and the posting timestamp", () => {
    const p = fromJSearch({ ...base, job_posted_at_datetime_utc: null, job_posted_at_timestamp: 1796860800, job_employment_types: ["CONTRACTOR", "FULLTIME"], job_offer_expiration_datetime_utc: "2026-12-31T00:00:00.000Z" });
    expect(toLead(p, profile)).toMatchObject({ employment: "Contract, full-time", closesOn: "2026-12-31", postedOn: "2026-12-10" });
  });
  it("skips part-time roles and remote jobs based outside Canada", () => {
    expect(toLead(fromJSearch({ ...base, job_employment_type: "PARTTIME" }), profile)).toEqual({ skip: "partTime" });
    expect(toLead(fromJSearch({ ...base, job_is_remote: true, job_country: "US" }, true), profile)).toEqual({ skip: "notRemote" });
    expect(toLead(fromJSearch({ ...base, job_is_remote: true }, true), profile)).toMatchObject({ arrangement: "Remote" });
  });
  it("uses the Google link when the apply link isn't https", () => {
    expect(fromJSearch({ ...base, job_apply_link: "http://example.com", job_google_link: "https://www.google.com/search?q=x" }).url).toBe("https://www.google.com/search?q=x");
    expect(fromJSearch({ ...base, job_apply_link: "javascript:alert(1)" }).url).toBe("");
  });
});

describe("real JSearch v5 postings", () => {
  // Trimmed from a real response: salary and date fields are often empty but written in the description.
  it("reads a salary range written in the description", () => {
    expect(salaryFromText("The salary range for this role is 78,000 CAD - 122,850 CAD . The salary range")).toEqual({ min: 78000, max: 122850 });
    expect(salaryFromText("Salary: $96,000 - 108,000 Annually")).toEqual({ min: 96000, max: 108000 });
    expect(salaryFromText("Pay: $90k–$110k plus bonus")).toEqual({ min: 90000, max: 110000 });
    expect(salaryFromText("$28 - $32 per hour")).toBeNull();
    expect(salaryFromText("up to $15,000 annually (USD in the US)")).toBeNull();
    expect(salaryFromText("Base pay $120,000 - $150,000 USD")).toBeNull();
  });
  it("uses job_uid as the id, and the date written in the description when the field is empty", () => {
    const p = fromJSearch({
      job_id: "U1UtZlJwQ3o5c1hUS1JwdUFBQUFBQT09OmM1MGRmZmEy", job_uid: "SU-fRpCz9sXTKRpuAAAAAA==", job_title: "Software Engineer", employer_name: "RTX",
      job_publisher: "RTX Careers - RTX Corporation", job_employment_types: [], job_apply_link: "https://careers.rtx.com/global/en/job/01834348/Software-Engineer",
      job_description: "Date Posted:\n2026-04-02\n\nCountry:\nCanada\n\nThe salary range for this role is 78,000 CAD - 122,850 CAD .",
      job_is_remote: false, job_posted_at_timestamp: null, job_posted_at_datetime_utc: null, job_location: "Calgary, AB, Canada", job_city: "Calgary", job_state: "Alberta", job_country: "CA",
      job_min_salary: null, job_max_salary: null, job_salary_period: null, job_highlights: {},
    });
    expect(p).toMatchObject({ id: "js:SU-fRpCz9sXTKRpuAAAAAA==", created: "2026-04-02", salaryMin: 78000, salaryMax: 122850, location: "Calgary, Alberta" });
    expect(toLead(p, profile)).toMatchObject({ postedOn: "2026-04-02", salaryNote: null });
  });
});

describe("planned searches", () => {
  it("searches each group in the city with one plain title, and remote Canada for priorities 1–2", () => {
    const all = allQueries(profile, "2026-01-01");
    expect(all.filter((q) => !q.remote)).toHaveLength(profile.groups.length);
    expect(all.filter((q) => q.remote)).toHaveLength(2);
    expect(all[0].query).toBe("Software Developer jobs in Calgary, Alberta");
    expect(all.find((q) => q.key === "tier1|remote")!.query).toBe("Software Developer remote jobs in Canada");
    expect(all.every((q) => !q.query.includes(" OR "))).toBe(true);
  });
  it("moves each group to its next title every day, so every title gets searched", () => {
    expect(allQueries(profile, "2026-01-02")[0].query).toBe("Software Engineer jobs in Calgary, Alberta");
    const dev = profile.groups[0];
    const seen = new Set(Array.from({ length: dev.titles.length }, (_, d) => allQueries(profile, `2026-01-${String(d + 1).padStart(2, "0")}`)[0].label));
    expect(seen.size).toBe(dev.titles.length);
  });
  it("always runs priority 1, and lets the other groups take turns across days", () => {
    const a = plannedQueries(profile, 7, "2026-12-10");
    const b = plannedQueries(profile, 7, "2026-12-11");
    expect(a).toHaveLength(7);
    expect(a.slice(0, 4).every((q) => q.daily)).toBe(true);
    const keys = (qs: { key: string }[]) => qs.map((q) => q.key);
    expect(keys(b.slice(0, 4))).toEqual(keys(a.slice(0, 4)));
    expect(keys(b.slice(4))).not.toEqual(keys(a.slice(4)));
    // Over a few days every group gets searched.
    const seen = new Set([0, 1, 2, 3].flatMap((d) => plannedQueries(profile, 7, `2026-12-1${d}`).map((q) => q.key)));
    expect(seen.size).toBe(allQueries(profile).length);
  });
});

describe("monthly budget", () => {
  it("spreads the searches left over the days until they renew", () => {
    // 14 days left is about 12 search days: 84 searches gives 7 a run.
    expect(searchesPerRun({ remaining: 84, limit: 200, resetsOn: "2026-12-24", checkedOn: "2026-12-10" }, "2026-12-10")).toBe(7);
    expect(searchesPerRun({ remaining: 5, limit: 200, resetsOn: "2026-12-24", checkedOn: "2026-12-10" }, "2026-12-10")).toBe(0);
    expect(searchesPerRun({ remaining: 200, limit: 200, resetsOn: "2026-12-12", checkedOn: "2026-12-10" }, "2026-12-10")).toBe(10);
  });
  it("starts a full month when nothing is saved or the reset date has passed", () => {
    expect(currentQuota(null, "2026-12-10")).toMatchObject({ remaining: 200, resetsOn: "2027-01-01" });
    expect(currentQuota({ remaining: 0, limit: 200, resetsOn: "2026-12-05", checkedOn: "2026-12-01" }, "2026-12-10")).toMatchObject({ remaining: 200 });
    expect(currentQuota({ remaining: 30, limit: 200, resetsOn: "2026-12-20", checkedOn: "2026-12-09" }, "2026-12-10")).toMatchObject({ remaining: 30 });
  });
});
