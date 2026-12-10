// Reads job-application emails: what kind of email it is (confirmation, rejection,
// interview invite, offer), which platform sent it, and the company and role.
// Pure functions, no server imports, so they can be unit-tested.

export type MailKind = "applied" | "screening" | "interview" | "offer" | "rejected" | "other";

export type JobMail = {
  id: string;
  threadId: string;
  from: string;      // address
  fromName: string;  // display name
  subject: string;
  text: string;      // snippet, or the start of the body when it was fetched
  date: string;      // ISO
};

/** Gmail search for everything that might be about an application. The classifier decides. */
export const ATS_DOMAINS = [
  "greenhouse-mail.io", "greenhouse.io", "hire.lever.co", "lever.co", "myworkday.com", "workday.com",
  "ashbyhq.com", "icims.com", "smartrecruiters.com", "smartrecruiters.net", "bamboohr.com", "jobvite.com",
  "taleo.net", "successfactors.com", "workablemail.com", "workable.com", "breezy.hr", "recruitee.com",
  "jazzhr.com", "applytojob.com", "dayforcehcm.com", "ultipro.com", "paylocity.com", "oraclecloud.com",
  "indeed.com", "indeedemail.com", "linkedin.com", "glassdoor.com", "ziprecruiter.com", "jobbank.gc.ca",
];

export const JOB_MAIL_QUERY =
  `(from:(${ATS_DOMAINS.join(" OR ")}) OR subject:("thank you for applying" OR "thanks for applying" OR "application received" OR "application submitted" OR "your application" OR "application confirmation" OR "received your application") OR "your application" OR "thank you for your interest") ` +
  `-from:jobalerts-noreply@linkedin.com -from:jobs-listings@linkedin.com -from:alert@indeed.com -from:donotreply@match.indeed.com -in:sent -in:chats`;

/* ---------- Classify ---------- */

const NOISE = /\b(jobs? (for you|alert|picks)|new jobs?|recommended (jobs?|for you)|is hiring|apply now|similar jobs|jobs you may|people (are )?viewing|top job|job matches|was viewed|viewed your (application|profile)|complete your (profile|application)|finish (your|applying)|started an application|saved jobs?|newsletter|webinar|unsubscribe from job)\b/i;
const OFFER = /\b(offer letter|pleased to (extend|offer)|job offer|extend (you )?an offer|offer of employment)\b/i;
const REJECTED = /(unfortunately|after careful (consideration|review)|regret to inform|not (be )?mov(e|ing) forward|decided (not )?to (move|proceed|pursue|go) (forward )?with (other|another|a different)|will not be (moving|proceeding)|(position|role) has (been|now been) filled|no longer (being )?consider|were not selected|not been selected|not to proceed|other candidates whose|decided to pursue other|unable to offer you)/i;
const INTERVIEW = /(schedule (an? |your |a time for )?(interview|call|chat|conversation)|invite you (to|for) (an? )?(interview|call|chat)|interview (invitation|invite|request|confirmation)|like to (set up|schedule|arrange|invite you)|book (a|an|your) (time|interview|call)|phone screen|availability for (an? )?(interview|call|chat)|move (you )?forward (to|with) (the next|an interview))/i;
const SCREENING = /(assessment|coding (challenge|test|exercise)|take[- ]home|hackerrank|codility|codesignal|testgorilla|questionnaire|video interview|one[- ]way interview|hirevue)/i;
const APPLIED = /(thank(s| you) for (applying|your application|submitting your application|your interest in)|application (received|submitted|confirmation|was sent|has been (received|submitted)|is (complete|received))|received your application|(we've|we have|we) received your|your application (to|for|at|was|has|with)|applied (to|for)|successfully (applied|submitted)|indeed application)/i;

export function classify(m: Pick<JobMail, "subject" | "text">): MailKind {
  const s = `${m.subject}\n${m.text}`;
  if (NOISE.test(m.subject)) return "other";
  if (OFFER.test(s)) return "offer";
  if (REJECTED.test(s)) return "rejected";
  if (INTERVIEW.test(s)) return "interview";
  if (SCREENING.test(s) && !APPLIED.test(m.subject)) return "screening";
  if (APPLIED.test(s)) return "applied";
  return "other";
}

/* ---------- Platform ---------- */

const PLATFORMS: [RegExp, string][] = [
  [/linkedin\.com$/, "LinkedIn"], [/indeed(email)?\.com$/, "Indeed"], [/glassdoor\.com$/, "Glassdoor"],
  [/ziprecruiter\.com$/, "ZipRecruiter"], [/jobbank\.gc\.ca$/, "Job Bank"],
  [/greenhouse(-mail)?\.io$/, "Greenhouse"], [/lever\.co$/, "Lever"], [/workday\.com$/, "Workday"],
  [/ashbyhq\.com$/, "Ashby"], [/icims\.com$/, "iCIMS"], [/smartrecruiters\.(com|net)$/, "SmartRecruiters"],
  [/bamboohr\.com$/, "BambooHR"], [/jobvite\.com$/, "Jobvite"], [/taleo\.net$/, "Taleo"],
  [/successfactors\.com$/, "SuccessFactors"], [/workable(mail)?\.com$/, "Workable"],
  [/(breezy\.hr|recruitee\.com|jazzhr\.com|applytojob\.com|dayforcehcm\.com|ultipro\.com|paylocity\.com|oraclecloud\.com)$/, "Company site"],
];
/** Job boards you apply through; the company's own system may email you as well. */
export const BOARDS = new Set(["LinkedIn", "Indeed", "Glassdoor", "ZipRecruiter", "Job Bank"]);

export const domainOf = (addr: string) => addr.split("@")[1]?.toLowerCase().trim() ?? "";

export function platformOf(from: string) {
  const d = domainOf(from);
  return PLATFORMS.find(([re]) => re.test(d))?.[1] ?? "Company site";
}

/* ---------- Company and role ---------- */

const GENERIC_MAIL = /^(gmail|outlook|hotmail|yahoo|icloud|live|msn|proton(mail)?|aol)\./;
const LEGAL = /,?\s+(inc\.?|incorporated|ltd\.?|limited|llc|l\.l\.c\.|corp\.?|corporation|co\.|plc|gmbh|ulc)$/i;

function tidy(s: string) {
  return s
    .replace(/[​-‏ ]/g, " ")
    .replace(/^[\s"'“”‘’:,\-–—|]+|[\s"'“”‘’:,.!\-–—|]+$/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Company name from a sender display name such as "Shopify Careers" or "Workday @ ATB". */
export function companyFromSender(fromName: string, from: string) {
  // A job board's own sender ("Indeed Apply", "LinkedIn Jobs") never names the employer.
  if (BOARDS.has(platformOf(from))) return "";
  const name = tidy(
    fromName
      .replace(/\b(careers?|recruiting|recruitment|talent( acquisition)?( team)?|hiring( team)?|jobs?|hr|people( team)?|team|notifications?|no-?reply|do-?not-?reply|via \w+|workday|greenhouse|lever|ashby|icims|smartrecruiters)\b/gi, " ")
      .replace(/[@|·•]/g, " ")
  );
  if (name && !/^(linkedin|indeed|glassdoor|ziprecruiter|job bank)$/i.test(name)) return name.replace(LEGAL, "");
  // Workday senders look like acme@myworkday.com: the mailbox is the company.
  const [local, domain = ""] = from.toLowerCase().split("@");
  if (/myworkday\.com$/.test(domain) && local && !/^(no-?reply|donotreply|workday)$/.test(local)) return cap(local.replace(/[._-]+/g, " "));
  // careers.acme.com or acme.com: the domain is the company.
  if (domain && !PLATFORMS.some(([re]) => re.test(domain)) && !GENERIC_MAIL.test(domain)) {
    const parts = domain.split(".");
    const core = parts.length > 2 && /^(careers?|jobs|talent|hr|mail|email|notifications?|recruiting|apply)$/.test(parts[0]) ? parts[1] : parts[parts.length - 2];
    if (core) return cap(core);
  }
  return "";
}

const cap = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

const COMPANY_RES = [
  /(?:items|application|resume)s? (?:were|was|has been) sent to ([^\n]+?)(?:\.(?:\s|$)|!|\n|$)/i, // Indeed: "The following items were sent to Acme Inc."
  /application (?:was )?sent to ([^.\n|]+?)(?:\s+[-–|]|[.\n]|$)/i,
  /(?:applying|applied|application) (?:to|at|with) ([A-Z][^.\n!|]{1,60}?)(?:[.!\n|]|,| for | - | – |$)/,
  /your interest in (?:joining |working (?:at|with|for) )?([A-Z][^.\n!|]{1,60}?)(?:[.!\n|]|,| and | for |$)/,
  /(?:position|role|opening|job) (?:at|with) ([A-Z][^.\n!|]{1,60}?)(?:[.!\n|]|,| has| was|$)/,
  /\bat ([A-Z][\w&.'’ -]{1,50}?)(?:[.!\n|]|,| has| was| is|$)/,
];

const ROLE_RES = [
  /indeed application:\s*(.+?)(?:\s+[-–|]|$)/i,
  /application (?:received|submitted|confirmation)\s*[:\-–]\s*(.+?)(?:\s+[-–|]\s+|\s+at\s+|$)/i,
  /(?:application|applying|applied) for (?:the |our )?(?:position of |role of )?(.+?)(?:\s+(?:position|role|job|opening|req\w*)\b|\s+at\s+|\s+with\s+|[.(\n!,]|\s+[-–|]|$)/i,
  /for (?:the |our )(.+?)\s+(?:position|role|job|opening)\b/i,
  /(?:position|role) of (.+?)(?:\s+at\s+|[.(\n!,]|$)/i,
  /\n\s*([A-Z][^\n]{2,80}?)\s*\n\s*[^\n]*?·/, // LinkedIn: role line followed by "Company · City"
  /^(.+?)\s+at\s+[A-Z]/i, // "Frontend Developer at Shopify"
];

const BAD_ROLE = /^(applying|apply|us|our team|join|you|your|the|a|an|this|that|it|them|our|my|thank|thanks|hi|hello|dear|application|interest)\b/i;

function firstMatch(res: RegExp[], text: string) {
  for (const re of res) {
    const m = text.match(re);
    const v = m?.[1] ? tidy(m[1]) : "";
    if (v && v.length >= 2 && v.length <= 90) return v;
  }
  return "";
}

export type Parsed = { company: string; role: string; platform: string; confident: boolean };

/** Best guess of company, role and platform from a job email. `confident` is false when a part is missing. */
export function parseJobMail(m: Pick<JobMail, "from" | "fromName" | "subject" | "text">): Parsed {
  const platform = platformOf(m.from);
  const subj = m.subject.replace(/^(re|fwd?):\s*/i, "").replace(/^[^,]{1,30},\s+(?=your application|thank)/i, "");
  const body = m.text.replace(/\r/g, "");

  let company = firstMatch(COMPANY_RES, subj) || firstMatch(COMPANY_RES, body);
  if (!company || BOARDS.has(company)) company = companyFromSender(m.fromName, m.from);
  company = company.replace(LEGAL, "").replace(/^the /i, "");
  if (/^(linkedin|indeed|glassdoor|us|our team|the team|you)$/i.test(company)) company = "";

  let role = firstMatch(ROLE_RES, subj) || firstMatch(ROLE_RES, body);
  if (role && (BAD_ROLE.test(role) || role.toLowerCase() === company.toLowerCase())) role = "";
  role = role.replace(new RegExp(`\\s+(at|with)\\s+${escapeRe(company)}.*$`, "i"), "").replace(/\s*\((?:req|job|id)[^)]*\)$/i, "").trim();

  return { company, role, platform, confident: !!company && !!role };
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") || "\\b\\B";

/* ---------- Matching ---------- */

/** "Shopify Inc." and "shopify" are the same company. */
export function normCompany(s: string) {
  return s.toLowerCase().replace(LEGAL, "").replace(/[^a-z0-9]+/g, " ").replace(/\b(the|careers?|canada|group)\b/g, "").trim();
}

export function sameCompany(a: string, b: string) {
  const x = normCompany(a), y = normCompany(b);
  if (!x || !y) return false;
  return x === y || (x.length >= 4 && y.startsWith(x)) || (y.length >= 4 && x.startsWith(y));
}

const RANK: Record<string, number> = { Applied: 0, "No response": 0, Screening: 1, Interview: 2, Rejected: 3, Offer: 4 };
const KIND_STATUS: Partial<Record<MailKind, string>> = { screening: "Screening", interview: "Interview", rejected: "Rejected", offer: "Offer" };

/** The status after a reply email, or null to leave it. Never moves backwards (a late assessment email won't undo an interview). */
export function nextStatus(current: string, kind: MailKind): string | null {
  const s = KIND_STATUS[kind];
  if (!s) return null;
  return RANK[s] > (RANK[current] ?? 0) || (current === "No response" && s !== "Rejected") || (s === "Rejected" && current !== "Offer" && current !== "Rejected") ? s : null;
}
