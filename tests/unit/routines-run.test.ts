// Runs the routines against a fake Fantastic.jobs and a fake Gmail, with the real database.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/google-token", () => ({ getGoogleAccessToken: async () => null }));
vi.mock("@/lib/groq", () => ({ groqEnabled: () => false, groqChat: async () => "{}" }));
vi.mock("@/lib/viewer", () => ({ getViewer: async () => null }));
vi.mock("@/lib/google-oauth", () => ({ refreshGoogleToken: async (rt: string) => {
  if (rt !== "good-refresh") throw new Error("invalid_grant");
  return { accessToken: "access", expiresAt: Math.floor(Date.now() / 1000) + 3600 };
} }));
process.env.FANTASTIC_JOBS_API_KEY = "test-key";
process.env.AUTH_SECRET = "test-secret-routines";

const { db } = await import("@/lib/db");
const { runJobSearch } = await import("@/lib/routines/job-search");
const { runRoutine, runDueFor, ensureRoutines } = await import("@/lib/routines/run");
const { storeRefreshToken } = await import("@/lib/token-store");
const { todayStr } = await import("@/lib/time");

const owner = `test_routines_${Date.now()}`;
const iso = new Date().toISOString();
const job = (id: number, title: string, organization: string, extra = {}) => ({
  id, title, organization, url: `https://example.com/${id}`, source: "linkedin", date_posted: iso, date_created: iso,
  locations_normalized: ["Calgary, Alberta, Canada"], ai_work_arrangement: "Hybrid", ai_employment_type: ["FULL_TIME"],
  ai_salary_currency: "CAD", ai_salary_min_value: 80000, ai_salary_max_value: 95000, ai_salary_unit_text: "YEAR",
  ai_key_skills: ["React", "TypeScript"], org_linkedin_recruitment_agency_derived: false, ...extra,
});
const fjJobs = [
  job(1, "Software Developer", "Northwind Energy"),
  job(2, "Senior Software Developer", "Northwind Energy Ltd."), // the same job posted twice
  job(3, "QA Analyst", "Chinook Logistics"),
  job(4, "Line Cook", "Diner"),
  job(5, "Backend Developer", "Applied Already Inc"),
  job(6, "Data Analyst", "Foothills", { ai_salary_min_value: null, ai_salary_max_value: null }),
  job(7, "Frontend Developer", "Ontario Only Co", { ai_work_arrangement: "Remote Solely", ai_remote_location_normalized: ["Ontario, Canada"] }),
];
const calls: { url: string; auth: string | null }[] = [];
const fakeFantastic = (async (url: string, init?: RequestInit) => {
  calls.push({ url, auth: new Headers(init?.headers).get("authorization") });
  // Each search returns everything; the remote search gets the remote-only posting.
  const jobs = url.includes("ai_work_arrangement") ? fjJobs.filter((j) => j.id === 7) : fjJobs.filter((j) => j.id !== 7);
  return new Response(JSON.stringify(jobs), { status: 200, headers: { "x-api-jobs-this-request": String(jobs.length), "x-api-jobs-remaining": "440", "x-api-jobs-limit": "500", "x-api-next-billing-date": "2027-01-03T00:00:00Z" } });
}) as unknown as typeof fetch;

const me = `${owner}@example.com`;
type M = { id: string; thread: string; from: string; subject: string; labels: string[]; extra?: Record<string, string> };
const mails: M[] = [
  { id: "g1", thread: "ta", from: "Sam Carter <sam@example.com>", subject: "Can you confirm Thursday?", labels: ["INBOX", "UNREAD"] },
  { id: "g2", thread: "tb", from: "Priya <priya@example.com>", subject: "Lunch?", labels: ["INBOX"] }, // you replied last
  { id: "g3", thread: "tc", from: "Shop <news@shop.example>", subject: "Sale", labels: ["INBOX", "CATEGORY_PROMOTIONS"], extra: { "List-Unsubscribe": "<x>" } },
  { id: "g4", thread: "td", from: "Greenhouse <no-reply@greenhouse.io>", subject: "Thank you for applying to Benevity", labels: ["INBOX"] },
];
const gmailFetch = (async (input: string) => {
  const u = new URL(input);
  const head = (m: M) => ({ id: m.id, threadId: m.thread, snippet: "", internalDate: String(Date.now() - 3600_000), labelIds: m.labels,
    payload: { headers: [{ name: "From", value: m.from }, { name: "Subject", value: m.subject }, ...Object.entries(m.extra ?? {}).map(([name, value]) => ({ name, value }))] } });
  let body: unknown = {};
  if (u.pathname.endsWith("/messages")) body = { messages: mails.map((m) => ({ id: m.id })) };
  else if (u.pathname.includes("/messages/")) body = head(mails.find((m) => m.id === u.pathname.split("/").pop())!);
  else if (u.pathname.includes("/threads/")) {
    const t = u.pathname.split("/").pop();
    const m = mails.find((x) => x.thread === t)!;
    body = { messages: t === "tb" ? [head(m), { ...head(m), id: "reply", labelIds: ["SENT"], payload: { headers: [{ name: "From", value: me }] } }] : [head(m)] };
  } else if (u.hostname.includes("calendar")) body = { items: [] };
  return new Response(JSON.stringify(body), { status: 200 });
}) as unknown as typeof fetch;

beforeAll(async () => {
  await db.jobApplication.create({ data: { ownerId: owner, company: "Applied Already", role: "Backend Developer", appliedOn: todayStr() } });
});
afterAll(async () => {
  for (const m of [db.jobLead, db.routineRun, db.routine, db.jobApplication, db.googleToken, db.setting, db.task] as unknown as { deleteMany: (a: unknown) => Promise<unknown> }[]) {
    await m.deleteMany({ where: { ownerId: owner } });
  }
  vi.unstubAllGlobals();
});

describe("daily job search", () => {
  it("saves new leads, once per job, skipping jobs you applied to", async () => {
    const s = await runJobSearch(owner, fakeFantastic);
    expect(calls.length).toBe(s.queries);
    expect(calls[0].url).toContain("https://data.fantastic.jobs/v1/active-jb?");
    expect(calls.some((c) => c.url.includes("/v1/active-ats?"))).toBe(true);
    expect(calls.every((c) => c.auth === "Bearer test-key")).toBe(true);
    const first = new URL(calls[0].url).searchParams;
    expect(first.get("title_advanced")).toContain("'software developer'");
    expect(first.get("location_advanced")).toBe("alberta");
    expect(Number(first.get("limit"))).toBeGreaterThan(0);
    const leads = await db.jobLead.findMany({ where: { ownerId: owner }, orderBy: { title: "asc" } });
    expect(leads.map((l) => [l.company, l.title])).toEqual([
      ["Foothills", "Data Analyst"],
      ["Chinook Logistics", "QA Analyst"],
      ["Northwind Energy", "Software Developer"],
    ]);
    expect(leads.find((l) => l.title === "Data Analyst")).toMatchObject({ review: true, salaryNote: "Not listed" });
    expect(s).toMatchObject({ added: 3, applied: 1, creditsLeft: 440 });
    // The remote job open only to Ontario residents is left out.
    expect(leads.some((l) => l.company === "Ontario Only Co")).toBe(false);
    const quota = await db.setting.findUnique({ where: { ownerId_key: { ownerId: owner, key: "jobSearchQuota" } } });
    expect(JSON.parse(quota!.value)).toMatchObject({ jobsRemaining: 440, jobsLimit: 500, resetsOn: "2027-01-03" });
  });
  it("doesn't add the same postings again the next day", async () => {
    const s = await runJobSearch(owner, fakeFantastic);
    expect(s.added).toBe(0);
    expect(await db.jobLead.count({ where: { ownerId: owner } })).toBe(3);
  });
});

describe("weekly admin review", () => {
  it("asks you to sign in again when no Google access is saved", async () => {
    const r = await runRoutine(owner, "adminReview", "manual");
    expect(r).toMatchObject({ ok: false, status: "signin" });
  });
  it("sorts the mail and lists only threads still waiting on you", async () => {
    await storeRefreshToken(owner, "good-refresh");
    vi.stubGlobal("fetch", gmailFetch);
    const r = await runRoutine(owner, "adminReview", "manual");
    expect(r.ok).toBe(true);
    const run = await db.routineRun.findFirst({ where: { ownerId: owner, kind: "adminReview", status: "done" } });
    const data = JSON.parse(run!.data!);
    expect(data.total).toBe(4);
    expect(data.waiting.map((w: { title: string }) => w.title)).toEqual(["Reply to Sam Carter: Can you confirm Thursday?"]);
    expect(data.categories.find((c: { name: string }) => c.name === "Job search").count).toBe(1);
    vi.unstubAllGlobals();
  });
});

describe("the scheduler", () => {
  it("runs a due routine once even when two ticks arrive together", async () => {
    await ensureRoutines(owner);
    expect(await db.setting.findUnique({ where: { ownerId_key: { ownerId: owner, key: "weeklyGoal" } } })).toMatchObject({ value: "15" });
    await db.routine.updateMany({ where: { ownerId: owner }, data: { enabled: false } });
    await db.routine.updateMany({ where: { ownerId: owner, kind: "careerCheckin" }, data: { enabled: true, days: "0,1,2,3,4,5,6", time: "00:00", lastRunOn: null } });
    const before = await db.routineRun.count({ where: { ownerId: owner, kind: "careerCheckin" } });
    const [a, b] = await Promise.all([runDueFor(owner, 20_000), runDueFor(owner, 20_000)]);
    expect([...a, ...b]).toEqual(["careerCheckin"]);
    expect(await db.routineRun.count({ where: { ownerId: owner, kind: "careerCheckin" } })).toBe(before + 1);
    expect(await runDueFor(owner, 20_000)).toEqual([]);
  });
});
