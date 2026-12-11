// Runs the Gmail job sync against a fake Gmail and the real (local or CI) database.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/google-token", () => ({ getGoogleAccessToken: async () => "test-token" }));
vi.mock("@/lib/groq", () => ({
  groqEnabled: () => true,
  groqChat: async () => JSON.stringify({ isApplication: true, company: "Pason", role: "QA Analyst" }),
}));
vi.mock("@/lib/viewer", () => ({ getViewer: async () => null }));

const { db } = await import("@/lib/db");
const { syncStep } = await import("@/lib/job-sync");

const owner = `test_sync_${Date.now()}`;
const day = (n: number) => new Date(Date.now() - n * 86400000).getTime();
type Fake = { id: string; from: string; subject: string; snippet: string; ago: number; body?: string; thread?: string };
const inbox: Fake[] = [
  { id: "m1", from: "LinkedIn <jobs-noreply@linkedin.com>", subject: "Angelika, your application was sent to Shopify", snippet: "Your application was sent to Shopify\nFrontend Developer\nShopify · Toronto", ago: 20 },
  { id: "m2", from: "Shopify <no-reply@us.greenhouse-mail.io>", subject: "Thank you for applying to Shopify", snippet: "Thanks for applying to Shopify. Your application for the Frontend Developer role has been received.", ago: 20, thread: "t2" },
  { id: "m3", from: "Shopify <no-reply@us.greenhouse-mail.io>", subject: "Your application to Shopify", snippet: "We'd like to schedule an interview with you next week.", ago: 12, thread: "t2" },
  { id: "m4", from: "Benevity <no-reply@hire.lever.co>", subject: "Thank you for your application to Benevity", snippet: "We've received your application for the Software Developer position.", ago: 15 },
  { id: "m5", from: "Benevity <no-reply@hire.lever.co>", subject: "Update on your application", snippet: "Unfortunately, we have decided to move forward with other candidates.", ago: 9 },
  { id: "m6", from: "Glassdoor <noreply@glassdoor.com>", subject: "Your application has been submitted", snippet: "Good luck!", ago: 5, body: "Good luck with your application." },
  { id: "m7", from: "LinkedIn <jobs-noreply@linkedin.com>", subject: "30 new jobs for you", snippet: "Apply now", ago: 3 },
  // Workable sends two confirmations a second apart, in separate threads: the company's and its own copy.
  { id: "m9", from: "Seeq <noreply@candidates.workablemail.com>", subject: "Senior Backend Software Engineer - AI - Seeq", snippet: "Hello Marie Angelika, Thank you for applying for the Senior Backend Software Engineer - AI role with Seeq! We have received your application and will review it as soon as possible.", ago: 1 },
  { id: "m10", from: "Workable <noreply@candidates.workablemail.com>", subject: "Thanks for applying to Seeq", snippet: "Seeq Your application for the Senior Backend Software Engineer - AI job was submitted successfully. Here's a copy of your application data for safekeeping.", ago: 1 },
  { id: "m8", from: "Enverus Careers <careers@enverus.com>", subject: "We received your application", snippet: "Thank you for applying for the Data Analyst position at Enverus.", ago: 60 },
];

function gmailResponse(url: string) {
  const u = new URL(url);
  if (u.pathname.endsWith("/messages")) return { messages: [...inbox].sort((a, b) => a.ago - b.ago).map((m) => ({ id: m.id })) };
  const id = u.pathname.split("/").pop()!;
  const m = inbox.find((x) => x.id === id)!;
  const base = { id: m.id, threadId: m.thread ?? `t-${m.id}`, snippet: m.snippet, internalDate: String(day(m.ago)) };
  const headers = [{ name: "From", value: m.from }, { name: "Subject", value: m.subject }];
  if (u.searchParams.get("format") === "full") {
    return { ...base, payload: { headers, mimeType: "text/plain", body: { data: Buffer.from(m.body ?? m.snippet).toString("base64url") } } };
  }
  return { ...base, payload: { headers } };
}

beforeAll(() => {
  vi.stubGlobal("fetch", async (url: string) => new Response(JSON.stringify(gmailResponse(url)), { status: 200 }));
});
afterAll(async () => {
  await db.applicationEmail.deleteMany({ where: { ownerId: owner } });
  await db.jobApplication.deleteMany({ where: { ownerId: owner } });
  await db.setting.deleteMany({ where: { ownerId: owner } });
  vi.unstubAllGlobals();
});

describe("Gmail job sync", () => {
  it("imports applications, merges duplicates and follows replies", async () => {
    let r = await syncStep(owner, true);
    for (let i = 0; r.ok && !r.done && i < 10; i++) r = await syncStep(owner, false);
    expect(r.ok && r.done).toBe(true);

    const apps = await db.jobApplication.findMany({ where: { ownerId: owner }, orderBy: { appliedOn: "asc" } });
    const by = (c: string) => apps.find((a) => a.company === c);
    expect(apps.map((a) => a.company).sort()).toEqual(["Benevity", "Enverus", "Pason", "Seeq", "Shopify"]);
    // Two Workable confirmations for the same job on the same day are one application.
    expect(by("Seeq")).toMatchObject({ role: "Senior Backend Software Engineer", source: "Workable" });

    // LinkedIn + Greenhouse confirmation = one application, credited to LinkedIn, moved to Interview by the reply.
    expect(by("Shopify")).toMatchObject({ role: "Frontend Developer", source: "LinkedIn", status: "Interview", needsCheck: false });
    expect(by("Shopify")!.firstReplyOn).toBeTruthy();
    expect(by("Benevity")).toMatchObject({ source: "Lever", status: "Rejected" });
    // Glassdoor's vague email was completed by AI.
    expect(by("Pason")).toMatchObject({ role: "QA Analyst", source: "Glassdoor", needsCheck: false });
    // Two months old with no reply.
    expect(by("Enverus")).toMatchObject({ status: "No response", source: "Company site" });

    const kinds = await db.applicationEmail.findMany({ where: { ownerId: owner }, select: { gmailId: true, kind: true } });
    expect(Object.fromEntries(kinds.map((k) => [k.gmailId, k.kind]))).toMatchObject({ m3: "interview", m5: "rejected", m7: "other" });
  });

  it("reads each email only once and doesn't re-list within 10 minutes", async () => {
    const before = await db.jobApplication.count({ where: { ownerId: owner } });
    const r = await syncStep(owner, false);
    expect(r).toMatchObject({ ok: true, done: true, added: 0 });
    const forced = await syncStep(owner, true);
    expect(forced).toMatchObject({ ok: true, done: true, added: 0, total: 0 });
    expect(await db.jobApplication.count({ where: { ownerId: owner } })).toBe(before);
  });

  it("leaves a status you set yourself alone", async () => {
    const shop = await db.jobApplication.findFirstOrThrow({ where: { ownerId: owner, company: "Shopify" } });
    await db.jobApplication.update({ where: { id: shop.id }, data: { status: "Offer", statusLocked: true } });
    await db.applicationEmail.deleteMany({ where: { ownerId: owner, gmailId: "m5" } }); // pretend m5 is new
    await syncStep(owner, true);
    expect((await db.jobApplication.findUniqueOrThrow({ where: { id: shop.id } })).status).toBe("Offer");
  });

  it("merges a job that an older reader saved twice, keeping the one you updated", async () => {
    const o2 = `${owner}_repair`;
    try {
      const base = { ownerId: o2, company: "Seeq", role: "Senior Backend Software Engineer - AI", appliedOn: "2026-12-11", source: "Workable" };
      const a = await db.jobApplication.create({ data: { ...base, gmailId: "old1", threadId: "x1" } });
      const b = await db.jobApplication.create({ data: { ...base, gmailId: "old2", threadId: "x2", status: "Screening", statusLocked: true } });
      const other = await db.jobApplication.create({ data: { ...base, role: "Data Engineer", gmailId: "old3", threadId: "x3" } });
      await db.applicationEmail.createMany({ data: [
        { ownerId: o2, gmailId: "old1", kind: "applied", date: "2026-12-11", applicationId: a.id },
        { ownerId: o2, gmailId: "old2", kind: "applied", date: "2026-12-11", applicationId: b.id },
      ] });
      await db.setting.create({ data: { ownerId: o2, key: "jobSync", value: JSON.stringify({ pending: [], total: 0, startedAt: 0, cursor: null, lastAt: Date.now(), more: false, version: 2 }) } });

      await syncStep(o2, false);

      const left = await db.jobApplication.findMany({ where: { ownerId: o2, company: "Seeq" } });
      expect(left.map((x) => x.id).sort()).toEqual([b.id, other.id].sort());
      expect((await db.applicationEmail.findMany({ where: { ownerId: o2, gmailId: { in: ["old1", "old2"] } } })).every((e) => e.applicationId === b.id)).toBe(true);
    } finally {
      await db.applicationEmail.deleteMany({ where: { ownerId: o2 } });
      await db.jobApplication.deleteMany({ where: { ownerId: o2 } });
      await db.setting.deleteMany({ where: { ownerId: o2 } });
    }
  });
});
