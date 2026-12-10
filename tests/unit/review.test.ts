import { describe, expect, it } from "vitest";
import { categorize, checkinStats, countCategories, fallbackPriorities, waitingCandidates, type ReviewMail } from "@/lib/routines/review";

let n = 0;
const mail = (o: Partial<ReviewMail>): ReviewMail => ({
  id: `m${++n}`, threadId: `t${n}`, from: "sam@example.com", fromName: "Sam", subject: "Hello", snippet: "",
  date: "2026-12-09T15:00:00.000Z", unread: true, link: "", bulk: false, labels: ["INBOX"], ...o,
});

describe("sorting the week's mail", () => {
  it("puts each email in a category", () => {
    expect(categorize(mail({ subject: "Thank you for applying to Benevity" }))).toBe("Job search");
    expect(categorize(mail({ from: "no-reply@cic.gc.ca", subject: "Message in your account" }))).toBe("Immigration & PR");
    expect(categorize(mail({ subject: "Your timesheet is due" }))).toBe("Work & invoices");
    expect(categorize(mail({ subject: "Your bill is ready", labels: ["INBOX", "CATEGORY_UPDATES"] }))).toBe("Bills & money");
    expect(categorize(mail({ subject: "50% off sale", bulk: true, labels: ["CATEGORY_PROMOTIONS"] }))).toBe("Newsletters & promos");
    expect(categorize(mail({ subject: "Lunch?" }))).toBe("Personal & other");
  });
  it("counts categories in a fixed order and leaves out empty ones", () => {
    const c = countCategories([mail({ subject: "Lunch?" }), mail({ subject: "Interview invite" }), mail({ subject: "Interview time" })]);
    expect(c).toEqual([{ name: "Job search", count: 2 }, { name: "Personal & other", count: 1 }]);
  });
  it("lists mail from real people that might need you, once per thread", () => {
    const list = [
      mail({ threadId: "a", date: "2026-12-08T10:00:00Z", subject: "Old" }),
      mail({ threadId: "a", date: "2026-12-09T10:00:00Z", subject: "Newer" }),
      mail({ from: "me@example.com" }),
      mail({ from: "no-reply@shop.example" }),
      mail({ bulk: true }),
      mail({ labels: ["INBOX", "CATEGORY_PROMOTIONS"] }),
      mail({ labels: [] }), // archived
    ];
    const out = waitingCandidates(list, "me@example.com");
    expect(out.map((m) => m.subject)).toEqual(["Newer"]);
  });
});

describe("Sunday check-in", () => {
  const app = (appliedOn: string, o = {}) => ({ company: "Acme", role: "Developer", appliedOn, status: "Applied", firstReplyOn: null, statusOn: null, needsCheck: false, ...o });
  it("counts the week from Monday and lists follow-ups due", () => {
    const s = checkinStats([
      app("2026-12-07"), app("2026-12-07"), app("2026-12-09"), app("2026-12-13"),
      app("2026-12-03"), // last week
      { ...app("2026-11-28"), company: "Benevity" }, // 15 days, no reply
      { ...app("2026-11-28"), company: "Replied Co", firstReplyOn: "2026-12-01" },
    ], "2026-12-13", 15);
    expect(s.week).toEqual({ start: "2026-12-07", end: "2026-12-13" });
    expect(s.count).toBe(4);
    expect(s.lastWeek).toBe(1);
    expect(s.perDay.map((d) => d.count)).toEqual([2, 0, 1, 0, 0, 0, 1]);
    expect(s.followUps.map((f) => f.title)).toEqual(["Follow up: Benevity, Developer", "Follow up: Acme, Developer"]); // oldest first
    expect(fallbackPriorities(s, 2, 1)[0]).toBe("Apply to your 2 saved leads (1 close this week).");
    expect(fallbackPriorities(s, 0, 0)[0]).toBe("11 more applications reaches your goal of 15.");
  });
});
