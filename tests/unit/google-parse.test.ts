import { describe, expect, it } from "vitest";
import { guessApplication, isInterview, needsAttention, parseCalendarItems, parseFrom, parseGmailMessage, type Mail } from "@/lib/google-parse";

describe("Gmail parsing", () => {
  it("splits display name and address", () => {
    expect(parseFrom('"Sam Carter" <sam@example.com>')).toEqual({ name: "Sam Carter", email: "sam@example.com" });
    expect(parseFrom("Jordan <jordan@x.com>")).toEqual({ name: "Jordan", email: "jordan@x.com" });
    expect(parseFrom("plain@x.com")).toEqual({ name: "plain@x.com", email: "plain@x.com" });
  });

  it("reads a metadata message", () => {
    const m = parseGmailMessage({
      id: "1", threadId: "t1", snippet: "Rock &amp; roll &#39;tonight&#39;", internalDate: "1765300000000", labelIds: ["UNREAD", "INBOX"],
      payload: { headers: [{ name: "From", value: "Priya <priya@x.com>" }, { name: "Subject", value: "Lunch?" }] },
    });
    expect(m).toMatchObject({ from: "priya@x.com", fromName: "Priya", subject: "Lunch?", unread: true, snippet: "Rock & roll 'tonight'" });
    expect(m.link).toContain("t1");
  });

  it("keeps people and drops automated senders", () => {
    const mk = (from: string) => ({ from }) as Mail;
    const kept = needsAttention(["sam@x.com", "no-reply@linkedin.com", "noreply@x.com", "donotreply@bank.ca", "notifications@github.com", "jordan@client.com"].map(mk));
    expect(kept.map((m) => m.from)).toEqual(["sam@x.com", "jordan@client.com"]);
  });

  it("drops bulk mail from ordinary-looking addresses", () => {
    const msg = (headers: { name: string; value: string }[]) =>
      parseGmailMessage({ id: "1", threadId: "t", payload: { headers: [{ name: "From", value: "Walmart Canada <hello@walmart.ca>" }, ...headers] } });
    const promo = msg([{ name: "List-Unsubscribe", value: "<mailto:u@walmart.ca>" }]);
    const bulk = msg([{ name: "Precedence", value: "bulk" }]);
    const person = msg([]);
    expect([promo.bulk, bulk.bulk, person.bulk]).toEqual([true, true, false]);
    expect(needsAttention([promo, bulk, person])).toEqual([person]);
  });
});

describe("guessApplication", () => {
  it.each([
    ["Shopify Careers", "Thank you for applying to Shopify", "We've received your application for Developer, Front End.", "Shopify", "Developer, Front End"],
    ["Helcim Talent", "Your application for Software Developer", "", "Helcim", "Software Developer"],
    ["Benevity via Workday", "Application received: Frontend Developer - Calgary", "", "Benevity", "Frontend Developer"],
    ["ATB Financial Careers", "Thanks for applying for the Business Analyst position", "", "ATB Financial", "Business Analyst"],
    ["Acme", "Thanks for applying!", "", "Acme", ""],
  ])("%s / %s", (fromName, subject, snippet, company, role) => {
    expect(guessApplication({ fromName, subject, snippet })).toEqual({ company, role });
  });
});

describe("Calendar parsing", () => {
  it("flags interviews, skips cancelled events and handles all-day events", () => {
    const ev = parseCalendarItems([
      { id: "a", summary: "Phone screen with Benevity", start: { dateTime: "2026-12-09T10:30:00-07:00" }, end: { dateTime: "2026-12-09T11:00:00-07:00" }, htmlLink: "https://calendar.google.com/x" },
      { id: "b", summary: "Gym", start: { dateTime: "2026-12-09T18:00:00-07:00" }, end: { dateTime: "2026-12-09T19:00:00-07:00" } },
      { id: "c", summary: "Cancelled thing", status: "cancelled", start: { dateTime: "2026-12-09T09:00:00-07:00" } },
      { id: "d", summary: "Holiday", start: { date: "2026-12-25" }, end: { date: "2026-12-26" } },
      { id: "e", summary: "Chat", description: "Hiring manager conversation", start: { dateTime: "2026-12-10T23:30:00-06:00" }, end: { dateTime: "2026-12-11T00:00:00-06:00" }, htmlLink: "javascript:alert(1)" },
    ]);
    expect(ev.map((e) => e.id)).toEqual(["a", "b", "d", "e"]);
    expect(ev.map((e) => e.interview)).toEqual([true, false, false, true]);
    expect(ev[2]).toMatchObject({ allDay: true, day: "2026-12-25" });
    expect(ev[3].day).toBe("2026-12-10"); // local day, not UTC
    expect(ev[3].link).toBeUndefined(); // only https links are kept
  });

  it("recognizes common interview wording", () => {
    expect(isInterview("Technical round – Neo")).toBe(true);
    expect(isInterview("Recruiter call: Helcim")).toBe(true);
    expect(isInterview("Dentist")).toBe(false);
  });

  it("does not count prep time as an interview", () => {
    expect(isInterview("Interview Preparation")).toBe(false);
    expect(isInterview("Mock interview practice")).toBe(false);
    expect(isInterview("Career Growth - Job Search, Send Applications & Interview Preparations")).toBe(false);
    expect(isInterview("Neo Financial", "Technical interview with the team")).toBe(true);
  });
});
