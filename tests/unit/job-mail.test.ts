import { describe, expect, it } from "vitest";
import { classify, companyFromSender, nextStatus, parseJobMail, platformOf, sameCompany } from "@/lib/job-mail";

const mail = (from: string, fromName: string, subject: string, text = "") => ({ from, fromName, subject, text });

describe("classify", () => {
  it("spots confirmations from each platform", () => {
    expect(classify({ subject: "Angelika, your application was sent to Shopify", text: "" })).toBe("applied");
    expect(classify({ subject: "Indeed Application: Frontend Developer", text: "Application submitted" })).toBe("applied");
    expect(classify({ subject: "Thank you for applying to Benevity", text: "" })).toBe("applied");
    expect(classify({ subject: "Application received - Business Analyst", text: "" })).toBe("applied");
    expect(classify({ subject: "Your application to Helcim", text: "" })).toBe("applied");
  });

  it("spots replies", () => {
    expect(classify({ subject: "Your application to Helcim", text: "Unfortunately, we have decided to move forward with other candidates." })).toBe("rejected");
    expect(classify({ subject: "Next steps", text: "We'd like to schedule an interview with you this week." })).toBe("interview");
    expect(classify({ subject: "Complete your coding assessment", text: "Please finish the HackerRank test" })).toBe("screening");
    expect(classify({ subject: "Offer letter - Software Developer", text: "" })).toBe("offer");
  });

  it("ignores job alerts and nudges", () => {
    expect(classify({ subject: "30 new jobs for you", text: "Apply now" })).toBe("other");
    expect(classify({ subject: "Your application was viewed by Shopify", text: "" })).toBe("other");
    expect(classify({ subject: "Lunch on Friday?", text: "" })).toBe("other");
  });
});

describe("platformOf", () => {
  it("maps sender domains", () => {
    expect(platformOf("jobs-noreply@linkedin.com")).toBe("LinkedIn");
    expect(platformOf("indeedapply@indeed.com")).toBe("Indeed");
    expect(platformOf("no-reply@us.greenhouse-mail.io")).toBe("Greenhouse");
    expect(platformOf("no-reply@hire.lever.co")).toBe("Lever");
    expect(platformOf("atb@myworkday.com")).toBe("Workday");
    expect(platformOf("noreply@glassdoor.com")).toBe("Glassdoor");
    expect(platformOf("careers@enverus.com")).toBe("Company site");
  });
});

describe("parseJobMail", () => {
  it("reads LinkedIn", () => {
    const p = parseJobMail(mail("jobs-noreply@linkedin.com", "LinkedIn", "Angelika, your application was sent to Shopify", "Your application was sent to Shopify\nFrontend Developer\nShopify · Toronto, ON (Remote)"));
    expect(p).toMatchObject({ company: "Shopify", role: "Frontend Developer", platform: "LinkedIn", confident: true });
  });

  it("reads Indeed", () => {
    const p = parseJobMail(mail("indeedapply@indeed.com", "Indeed Apply", "Indeed Application: Junior Web Developer", "Application submitted Junior Web Developer Arcurve - Calgary, AB"));
    expect(p.role).toBe("Junior Web Developer");
    expect(p.platform).toBe("Indeed");
  });

  it("never takes Indeed's sender name for the employer", () => {
    // The snippet and plain-text part of an Indeed confirmation don't name the employer.
    const short = parseJobMail(mail("indeedapply@indeed.com", "Indeed Apply", "Indeed Application: Software Developer", "We'll help you get started"));
    expect(short).toMatchObject({ company: "", role: "Software Developer", confident: false });
    // The HTML part does.
    const full = parseJobMail(mail("indeedapply@indeed.com", "Indeed Apply", "Indeed Application: Software Developer",
      "Your application has been submitted. Good luck!\n\nApplication submitted\nSoftware Developer\nHelm Operations Software inc\n- Remote\nThe following items were sent to Helm Operations Software inc. Good luck!\nApplication\nResume"));
    expect(full).toMatchObject({ company: "Helm Operations Software", role: "Software Developer", platform: "Indeed", confident: true });
  });

  it("reads Greenhouse", () => {
    const p = parseJobMail(mail("no-reply@us.greenhouse-mail.io", "Benevity", "Thank you for applying to Benevity", "Hi Angelika, Thanks for applying to Benevity. Your application for the Software Developer role has been received."));
    expect(p).toMatchObject({ company: "Benevity", role: "Software Developer", platform: "Greenhouse", confident: true });
  });

  it("reads Lever", () => {
    const p = parseJobMail(mail("no-reply@hire.lever.co", "Symend", "Thank you for your application to Symend", "Thanks for your interest in Symend. We've received your application for the Product Analyst position."));
    expect(p).toMatchObject({ company: "Symend", role: "Product Analyst", platform: "Lever" });
  });

  it("reads Workday", () => {
    const p = parseJobMail(mail("atb@myworkday.com", "Workday", "Application received - Business Analyst", "Thank you for applying."));
    expect(p).toMatchObject({ company: "Atb", role: "Business Analyst", platform: "Workday" });
  });

  it("reads a company's own system", () => {
    const p = parseJobMail(mail("careers@enverus.com", "Enverus Careers", "We received your application", "Thank you for applying for the Data Analyst position at Enverus."));
    expect(p).toMatchObject({ company: "Enverus", role: "Data Analyst", platform: "Company site", confident: true });
  });

  it("flags what it can't read", () => {
    const p = parseJobMail(mail("noreply@glassdoor.com", "Glassdoor", "Your application has been submitted", "Good luck!"));
    expect(p.confident).toBe(false);
  });
});

describe("matching", () => {
  it("treats legal suffixes and case as the same company", () => {
    expect(sameCompany("Shopify Inc.", "shopify")).toBe(true);
    expect(sameCompany("ATB Financial", "ATB")).toBe(false); // too short to prefix-match safely
    expect(sameCompany("Neo Financial", "Neo Financial Technologies")).toBe(true);
    expect(sameCompany("Benevity", "Helcim")).toBe(false);
  });

  it("reads the company from a sender name", () => {
    expect(companyFromSender("Shopify Careers", "careers@shopify.com")).toBe("Shopify");
    expect(companyFromSender("", "talent@careers.mogo.ca")).toBe("Mogo");
    expect(companyFromSender("Indeed Apply", "indeedapply@indeed.com")).toBe("");
    expect(companyFromSender("LinkedIn Jobs", "jobs-noreply@linkedin.com")).toBe("");
  });

  it("moves status forward, never back", () => {
    expect(nextStatus("Applied", "interview")).toBe("Interview");
    expect(nextStatus("Interview", "screening")).toBeNull();
    expect(nextStatus("Interview", "rejected")).toBe("Rejected");
    expect(nextStatus("Offer", "rejected")).toBeNull();
    expect(nextStatus("No response", "screening")).toBe("Screening");
    expect(nextStatus("Applied", "applied")).toBeNull();
  });
});
