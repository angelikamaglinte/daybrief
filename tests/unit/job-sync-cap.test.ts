// More job emails than one listing reads: the sync must keep going back, and a
// rejection read before its (older) confirmation must still be attached.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

process.env.JOB_SYNC_LIST_CAP = "5";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/google-token", () => ({ getGoogleAccessToken: async () => "test-token" }));
vi.mock("@/lib/groq", () => ({ groqEnabled: () => false, groqChat: async () => "{}" }));
vi.mock("@/lib/viewer", () => ({ getViewer: async () => null }));

const { db } = await import("@/lib/db");
const { syncStep } = await import("@/lib/job-sync");

const owner = `test_cap_${Date.now()}`;
const at = (daysAgo: number) => Date.now() - daysAgo * 86400000;
type Fake = { id: string; from: string; subject: string; snippet: string; ago: number };
const companies = ["Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot", "Golf", "Hotel", "India"];
const inbox: Fake[] = [
  // Newest: the rejection for an application made long ago.
  { id: "rej", from: "Juliet <no-reply@hire.lever.co>", subject: "Update on your application", snippet: "Unfortunately, we have decided to move forward with other candidates.", ago: 2 },
  ...companies.map((c, i) => ({ id: `a${i}`, from: `${c} <no-reply@us.greenhouse-mail.io>`, subject: `Thank you for applying to ${c}`, snippet: `Your application for the Developer role at ${c} has been received.`, ago: 5 + i * 10 })),
  // Oldest: its confirmation, beyond the first listing.
  { id: "conf", from: "Juliet <no-reply@hire.lever.co>", subject: "Thank you for your application to Juliet", snippet: "We've received your application for the Analyst position.", ago: 150 },
];

function respond(url: string) {
  const u = new URL(url);
  if (u.pathname.endsWith("/messages")) {
    const before = u.searchParams.get("q")!.match(/before:(\d+)/)?.[1];
    const list = inbox.filter((m) => !before || at(m.ago) < Number(before) * 1000).sort((a, b) => a.ago - b.ago);
    const start = Number(u.searchParams.get("pageToken") ?? 0);
    const page = list.slice(start, start + 3); // small pages, to exercise paging
    return { messages: page.map((m) => ({ id: m.id })), ...(start + 3 < list.length ? { nextPageToken: String(start + 3) } : {}) };
  }
  const m = inbox.find((x) => x.id === u.pathname.split("/").pop())!;
  return { id: m.id, threadId: `t-${m.id}`, snippet: m.snippet, internalDate: String(at(m.ago)), payload: { headers: [{ name: "From", value: m.from }, { name: "Subject", value: m.subject }] } };
}

beforeAll(() => vi.stubGlobal("fetch", async (url: string) => new Response(JSON.stringify(respond(url)))));
afterAll(async () => {
  await db.applicationEmail.deleteMany({ where: { ownerId: owner } });
  await db.jobApplication.deleteMany({ where: { ownerId: owner } });
  await db.setting.deleteMany({ where: { ownerId: owner } });
  vi.unstubAllGlobals();
});

describe("Gmail job sync with more mail than one listing", () => {
  it("reads all of it and attaches a reply that was read before its confirmation", async () => {
    let r = await syncStep(owner, true);
    let steps = 1;
    while (r.ok && !r.done && steps < 30) { r = await syncStep(owner, false); steps++; }
    expect(r.ok && r.done).toBe(true);
    expect(steps).toBeGreaterThanOrEqual(2); // it had to list more than once

    const apps = await db.jobApplication.findMany({ where: { ownerId: owner } });
    expect(apps.map((a) => a.company).sort()).toEqual([...companies, "Juliet"].sort());
    const juliet = apps.find((a) => a.company === "Juliet")!;
    expect(juliet).toMatchObject({ status: "Rejected", role: "Analyst" });
    expect(await db.applicationEmail.count({ where: { ownerId: owner } })).toBe(inbox.length);
  });
});
