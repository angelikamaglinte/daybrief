import { describe, expect, it } from "vitest";
import { appliedAlready, closingDate, dedupe, groupKeywords, guessNoc, isAgency, matchGroup, toLead, type Lead, type Posting } from "@/lib/routines/leads";
import { DEFAULT_GROUPS, parseProfile } from "@/lib/routines/profile";

const profile = parseProfile("");
const post = (o: Partial<Posting>): Posting => ({
  id: "fj:1", title: "Software Developer", company: "Northwind Energy", location: "Calgary, Alberta", description: "",
  created: "2026-12-09T15:00:00Z", url: "https://example.com", salaryMin: 85000, salaryMax: 100000, contractType: "permanent", contractTime: "full_time", ...o,
});
const lead = (p: Partial<Posting>) => toLead(post(p), profile) as Lead;

describe("matching postings to your role groups", () => {
  it("picks the highest-priority group and folds spellings together", () => {
    expect(matchGroup("Senior Front-End Developer (React)", DEFAULT_GROUPS)?.group.name).toBe("Software development");
    expect(matchGroup("Machine Learning Engineer II", DEFAULT_GROUPS)?.group.tier).toBe(1);
    expect(matchGroup("Q.A. Analyst", DEFAULT_GROUPS)?.group.name).toBe("QA & testing");
    expect(matchGroup("Executive Assistant to the CEO", DEFAULT_GROUPS)?.group.tier).toBe(3);
    expect(matchGroup("Mechanical Engineer", DEFAULT_GROUPS)).toBeNull();
    expect(matchGroup("Senior .NET Developer", DEFAULT_GROUPS)?.title).toBe(".NET Developer");
  });
  it("searches with distinctive words only, so 'engineer' doesn't bring in mechanical jobs", () => {
    const kw = groupKeywords(DEFAULT_GROUPS[0]);
    expect(kw).toContain("developer");
    expect(kw).not.toContain("engineer");
  });
});

describe("possible NOC codes", () => {
  it("guesses from the title, and says when it can't", () => {
    expect(guessNoc("Full Stack Developer")).toMatchObject({ noc: "21232", teer: "1" });
    expect(guessNoc("Frontend Engineer")?.noc).toBe("21234");
    expect(guessNoc("Software Engineer")?.noc).toBe("21231");
    expect(guessNoc("SDET")?.noc).toBe("22222");
    expect(guessNoc("Service Desk Analyst")).toMatchObject({ noc: "22221", teer: "2" });
    expect(guessNoc("Administrative Assistant")?.teer).toBe("3");
    expect(guessNoc("IT Project Coordinator")).toBeNull();
  });
});

describe("turning a posting into a lead", () => {
  it("fills in the details and scores the fit", () => {
    const l = lead({ description: "Hybrid team using React, TypeScript and PostgreSQL." });
    expect(l).toMatchObject({ tier: 1, noc: "21232", teer: "1", arrangement: "Hybrid", employment: "Permanent, full-time", review: false, agency: false, postedOn: "2026-12-09" });
    expect(l.fitNote).toContain("TypeScript");
    expect(l.fit).toBeGreaterThanOrEqual(75);
  });
  it("puts unlisted or estimated salaries, low pay and unclear NOCs in Check these", () => {
    expect(lead({ salaryMin: null, salaryMax: null })).toMatchObject({ review: true, salaryNote: "Not listed" });
    expect(lead({ salaryPredicted: true })).toMatchObject({ review: true, salaryNote: "Not listed", salaryMax: null });
    expect(lead({ salaryMin: 45000, salaryMax: 52000 })).toMatchObject({ review: true, salaryNote: "Below your $60k floor" });
    expect(lead({ title: "IT Project Coordinator" })).toMatchObject({ review: true, noc: null });
  });
  it("leaves out part-time, contractor and not-really-remote postings", () => {
    expect(toLead(post({ contractTime: "part_time" }), profile)).toEqual({ skip: "partTime" });
    expect(toLead(post({ description: "This is an independent contractor role (T4A)." }), profile)).toEqual({ skip: "contractor" });
    expect(toLead(post({ remoteQuery: true, description: "Onsite in Toronto" }), profile)).toEqual({ skip: "notRemote" });
    expect(toLead(post({ remoteQuery: true, description: "Fully remote across Canada" }), profile)).toMatchObject({ arrangement: "Remote" });
    expect(toLead(post({ title: "Line Cook" }), profile)).toEqual({ skip: "noMatch" });
  });
  it("tells agencies from employers and reads closing dates", () => {
    expect(isAgency("Robert Half")).toBe(true);
    expect(isAgency("Talentlink Recruiting")).toBe(true);
    expect(isAgency("Northwind Energy")).toBe(false);
    expect(closingDate("Closing date: December 23, 2026.", "2026-12-09")).toBe("2026-12-23");
    expect(closingDate("Apply by Jan 5", "2026-12-20")).toBe("2027-01-05");
    expect(closingDate("Great benefits", "2026-12-09")).toBeNull();
  });
});

describe("duplicates and jobs you applied to", () => {
  it("keeps one lead per job, preferring the direct employer", () => {
    const a = { ...lead({ id: "fj:1" }), agency: true };
    const b = lead({ id: "fj:2", title: "Sr. Software Developer" });
    const out = dedupe([a, b]);
    expect(out).toHaveLength(1);
    expect(out[0].externalId).toBe("fj:2");
  });
  it("spots a job you already applied to, give or take Senior", () => {
    const apps = [{ company: "Northwind Energy Inc.", role: "Senior Software Developer" }];
    expect(appliedAlready({ company: "Northwind Energy", title: "Software Developer" }, apps)).toBe(true);
    expect(appliedAlready({ company: "Northwind Energy", title: "QA Analyst" }, apps)).toBe(false);
  });
});

describe("agency names", () => {
  it("treats recruiting firms named '… Search & Consulting' as agencies", async () => {
    const { isAgency } = await import("@/lib/routines/leads");
    expect(isAgency("Alquemy Search & Consulting")).toBe(true);
    expect(isAgency("Calgary Search Group")).toBe(true);
    expect(isAgency("Plotly")).toBe(false);
  });
});
