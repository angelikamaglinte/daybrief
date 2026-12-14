// Indeed confirmations name the employer only in the HTML part. Checks that a week of them
// (as in a real inbox) becomes one application each, and that data saved by the older
// reader, under the company "Indeed Apply", is repaired.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/google-token", () => ({ getGoogleAccessToken: async () => "test-token" }));
vi.mock("@/lib/groq", () => ({ groqEnabled: () => false, groqChat: async () => "{}" }));
vi.mock("@/lib/viewer", () => ({ getViewer: async () => null }));

const { db } = await import("@/lib/db");
const { syncStep } = await import("@/lib/job-sync");
const { todayStr } = await import("@/lib/time");
// The day the emails below arrived (30 hours ago), so the test doesn't depend on today's date.
const emailDay = todayStr(new Date(Date.now() - 30 * 3600000));

const owner = `test_indeed_${Date.now()}`;
const ago = (h: number) => String(Date.now() - h * 3600000);
const indeedHtml = (role: string, company: string) =>
  `<html><head><style>a{color:red}</style></head><body><span>We'll help you get started</span>&zwnj; &zwnj;
   <h1>Application submitted</h1><div>${role}</div><div>${company}</div><div>- Remote</div>
   <p>The following items were sent to ${company}. Good luck!</p><ul><li>Application</li><li>Resume</li></ul></body></html>`;
const indeedPlain = "Your application has been submitted. Good luck!\nIf you notice an error in your application, please Contact Indeed";

type Fake = { id: string; from: string; subject: string; snippet: string; hours: number; plain: string; html?: string };
const inbox: Fake[] = [
  { id: "i1", from: "Indeed Apply <indeedapply@indeed.com>", subject: "Indeed Application: Senior Software Developer", snippet: "We'll help you get started", hours: 30, plain: indeedPlain, html: indeedHtml("Senior Software Developer", "VEERUM") },
  { id: "c1", from: "Collage HR <no-reply@collage.co>", subject: "Thank you for your application to VEERUM", snippet: "Hi Marie, Thanks for your interest in VEERUM. This email is a confirmation that we have received your application for the Senior Software Developer position.", hours: 30, plain: "Thanks for your interest in VEERUM. This email is a confirmation that we have received your application for the Senior Software Developer position." },
  { id: "i2", from: "Indeed Apply <indeedapply@indeed.com>", subject: "Indeed Application: Intermediate / Senior Software Developer (AI Focused)", snippet: "We'll help you get started", hours: 8, plain: indeedPlain, html: indeedHtml("Intermediate / Senior Software Developer (AI Focused)", "ROK Software") },
  { id: "i3", from: "Indeed Apply <indeedapply@indeed.com>", subject: "Indeed Application: Software Developer", snippet: "We'll help you get started", hours: 7, plain: indeedPlain, html: indeedHtml("Software Developer", "Helm Operations Software inc") },
];

function gmailResponse(url: string) {
  const u = new URL(url);
  if (u.pathname.endsWith("/messages")) return { messages: [...inbox].sort((a, b) => a.hours - b.hours).map((m) => ({ id: m.id })) };
  const m = inbox.find((x) => x.id === u.pathname.split("/").pop())!;
  const base = { id: m.id, threadId: `t-${m.id}`, snippet: m.snippet, internalDate: ago(m.hours) };
  const headers = [{ name: "From", value: m.from }, { name: "Subject", value: m.subject }];
  if (u.searchParams.get("format") !== "full") return { ...base, payload: { headers } };
  const b64 = (s: string) => ({ data: Buffer.from(s).toString("base64url") });
  const parts = [{ mimeType: "text/plain", body: b64(m.plain) }, ...(m.html ? [{ mimeType: "text/html", body: b64(m.html) }] : [])];
  return { ...base, payload: { headers, mimeType: "multipart/alternative", parts } };
}

async function syncAll() {
  let r = await syncStep(owner, true);
  for (let i = 0; r.ok && !r.done && i < 10; i++) r = await syncStep(owner, false);
  expect(r.ok && r.done).toBe(true);
  return db.jobApplication.findMany({ where: { ownerId: owner }, orderBy: { company: "asc" } });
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

describe("Indeed confirmations", () => {
  it("repairs applications an older reader saved under “Indeed Apply”", async () => {
    // What the old reader left behind: one "Indeed Apply" application that swallowed all three
    // Indeed emails, plus VEERUM from its own careers site, and every email marked as read.
    const old = await db.jobApplication.create({ data: { ownerId: owner, company: "Indeed Apply", role: "Senior Software Developer", appliedOn: emailDay, source: "Indeed", status: "Applied", gmailId: "i1" } });
    await db.jobApplication.create({ data: { ownerId: owner, company: "VEERUM", role: "Senior Software Developer", appliedOn: emailDay, source: "Company site", status: "Applied", gmailId: "c1" } });
    await db.applicationEmail.createMany({ data: ["i1", "i2", "i3"].map((g) => ({ ownerId: owner, gmailId: g, kind: "applied", date: emailDay, applicationId: old.id })) });
    await db.applicationEmail.create({ data: { ownerId: owner, gmailId: "c1", kind: "applied", date: emailDay } });
    await db.setting.create({ data: { ownerId: owner, key: "jobSync", value: JSON.stringify({ pending: [], total: 4, startedAt: 1, cursor: Math.floor(Date.now() / 1000), lastAt: Date.now(), more: false }) } });

    const apps = await syncAll();
    expect(apps.map((a) => [a.company, a.role, a.source])).toEqual([
      ["Helm Operations Software", "Software Developer", "Indeed"],
      ["ROK Software", "Intermediate / Senior Software Developer (AI Focused)", "Indeed"],
      // Indeed + VEERUM's own confirmation = one application, credited to Indeed.
      ["VEERUM", "Senior Software Developer", "Indeed"],
    ]);
    expect(apps.every((a) => !a.needsCheck)).toBe(true);
  });

  it("a fresh inbox gives one application per confirmation, and the repair runs only once", async () => {
    await db.applicationEmail.deleteMany({ where: { ownerId: owner } });
    await db.jobApplication.deleteMany({ where: { ownerId: owner } });
    const apps = await syncAll();
    expect(apps.map((a) => a.company)).toEqual(["Helm Operations Software", "ROK Software", "VEERUM"]);
    const state = JSON.parse((await db.setting.findFirstOrThrow({ where: { ownerId: owner, key: "jobSync" } })).value);
    expect(state.version).toBe(3);
  });
});
