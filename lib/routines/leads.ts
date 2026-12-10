// Turns raw job postings into leads: which role group they match, a possible NOC code,
// salary and PR checks, and a fit score. Pure functions, no server imports.
import { normCompany, sameCompany } from "../job-mail";
import { skillList, type RoleGroup, type SearchProfile } from "./profile";

export type Posting = {
  id: string; // "fj:123"
  title: string;
  company: string;
  location: string;
  description: string;
  created: string; // ISO
  url: string;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryPredicted?: boolean;
  contractType?: string | null; // permanent | contract
  contractTime?: string | null; // full_time | part_time
  remoteQuery?: boolean; // found by the remote-in-Canada search
  arrangement?: string | null; // Remote | Hybrid | Onsite, when the source says
  contractor?: boolean; // the source marks it as an independent-contractor role
  agency?: boolean | null; // the source knows whether the employer is a recruiting agency
  closesOn?: string | null; // YYYY-MM-DD, when the source gives an expiry date
};

export type Lead = {
  externalId: string; title: string; company: string; location: string; arrangement: string | null;
  salaryMin: number | null; salaryMax: number | null; salaryNote: string | null; employment: string | null;
  postedOn: string; closesOn: string | null; url: string; agency: boolean; tier: number; groupName: string;
  noc: string | null; teer: string | null; nocNote: string | null; fit: number; fitNote: string | null; review: boolean;
};

export type Skip = "noMatch" | "partTime" | "contractor" | "notRemote";

/** Lowercase words, with spellings folded together: "Front-End" and "frontend" match. */
export function norm(s: string) {
  return ` ${s.toLowerCase()
    .replace(/\.net\b/g, " dotnet ")
    .replace(/\bfront[\s-]?end\b/g, "frontend")
    .replace(/\bback[\s-]?end\b/g, "backend")
    .replace(/\bfull[\s-]?stack\b/g, "fullstack")
    .replace(/\bai\s*\/\s*ml\b/g, "ai ml")
    .replace(/\bq\.?a\.?\b/g, "qa")
    .replace(/[^a-z0-9+#]+/g, " ")
    .trim()} `;
}

const words = (s: string) => norm(s).trim().split(" ").filter(Boolean);

/** The best (highest-priority) role group whose job title appears in the posting's title. */
export function matchGroup(title: string, groups: RoleGroup[]): { group: RoleGroup; title: string } | null {
  const t = norm(title);
  let best: { group: RoleGroup; title: string; score: number } | null = null;
  for (const g of groups) {
    for (const want of g.titles) {
      const w = words(want);
      if (!w.length || !w.every((x) => t.includes(` ${x} `))) continue;
      const score = (4 - g.tier) * 100 + w.length; // tier first, then the more specific title
      if (!best || score > best.score) best = { group: g, title: want, score };
    }
  }
  return best && { group: best.group, title: best.title };
}

// Words that would flood a search with unrelated jobs ("engineer" brings mechanical engineers).
const GENERIC = new Set(["engineer", "analyst", "specialist", "technician", "coordinator", "officer", "assistant", "consultant", "and", "in", "of", "the", "it", "business", "information", "test", "support"]);

/** Search words for a group: the distinctive words of its titles. */
export function groupKeywords(g: RoleGroup) {
  const out = new Set<string>();
  for (const t of g.titles) for (const w of words(t)) if (!GENERIC.has(w) && w.length > 1) out.add(w === "dotnet" ? ".net" : w);
  // A group made only of generic words still needs something to search for.
  if (!out.size) for (const t of g.titles) out.add(words(t).slice(-1)[0]);
  return [...out].slice(0, 20);
}

// Possible NOC 2021 codes from the job title. A guess: the real code depends on the duties.
const NOC_RULES: [RegExp, string, string, string][] = [
  [/\b(machine learning|ml engineer|mlops|computer vision|data scientist)\b/, "21211", "1", "Data scientists"],
  [/\b(ai|ml|llm|genai|generative|agentic|artificial intelligence)\b/, "21231", "1", "Software engineers and designers"],
  [/\b(sdet|software development engineer in test|qa|quality assurance|tester|test automation|testing)\b/, "22222", "2", "Information systems testing technicians"],
  [/\b(software engineer|software engineering|engineer software)\b/, "21231", "1", "Software engineers and designers"],
  [/\b(web developer|frontend|web programmer)\b/, "21234", "1", "Web developers and programmers"],
  [/\b(developer|programmer|fullstack|backend|dotnet|java|servicenow|integration engineer)\b/, "21232", "1", "Software developers and programmers"],
  [/\b(application support|technical support|it support|service desk|help ?desk|production support|user support|desktop support)\b/, "22221", "2", "User support technicians"],
  [/\b(data engineer|database|sql|business intelligence|bi|data analyst|reporting analyst)\b/, "21223", "1", "Database analysts and data administrators"],
  [/\b(business systems|systems analyst|functional analyst|application analyst|technical business analyst|it business analyst)\b/, "21221", "1", "Business systems specialists"],
  [/\b(it analyst|information systems)\b/, "21222", "1", "Information systems specialists"],
  [/\b(management consultant|business operations analyst|business process analyst|operations analyst)\b/, "11201", "1", "Business management consulting"],
  [/\bexecutive assistant\b/, "12100", "2", "Executive assistants"],
  [/\b(administrative assistant|office assistant)\b/, "13110", "3", "Administrative assistants"],
  [/\b(administrative officer|office administrator|office coordinator|office manager)\b/, "13100", "3", "Administrative officers"],
];

export function guessNoc(title: string): { noc: string; teer: string; label: string } | null {
  const t = norm(title);
  for (const [re, noc, teer, label] of NOC_RULES) if (re.test(t)) return { noc, teer, label };
  return null;
}

const AGENCY = /\b(recruit\w*|staffing|talent|personnel|placement|search (?:partners|group|inc|ltd|and|& consulting)|headhunt\w*|robert half|randstad|adecco|hays|manpower|kelly services|procom|teksystems|altis|s\.?i\.? systems|insight global|modis|akkodis|vaco|creative group|jobs? inc)\b/i;
export const isAgency = (company: string) => AGENCY.test(company);

const CONTRACTOR = /\b(independent contractor|1099|corp[\s-]?to[\s-]?corp|c2c|incorporated contractor|t4a|self[\s-]?employed|own (registered )?business number)\b/i;

const MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec";
/** A closing date written in the posting ("Closing date: December 23, 2026"). */
export function closingDate(text: string, postedOn: string): string | null {
  const m = text.match(new RegExp(`(?:closing date|closes|apply by|deadline|posting expires?)[:\\s-]*(?:on\\s+)?((?:${MONTHS})[a-z]*\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?)`, "i"));
  if (!m) return null;
  const year = m[2] ?? postedOn.slice(0, 4);
  const d = new Date(`${m[1].replace(/(st|nd|rd|th)\b/, "").replace(/,?\s*\d{4}$/, "")} ${year} 12:00 UTC`);
  if (Number.isNaN(d.getTime())) return null;
  let s = d.toISOString().slice(0, 10);
  if (s < postedOn && !m[2]) s = `${Number(year) + 1}${s.slice(4)}`;
  return s >= postedOn ? s : null;
}

function arrangementOf(text: string, remoteQuery?: boolean): string | null {
  const t = text.toLowerCase();
  if (/\bhybrid\b/.test(t)) return "Hybrid";
  if (/\b(fully remote|remote[- ]first|100% remote|work from home|remote)\b/.test(t)) return "Remote";
  if (/\b(on[- ]?site|in[- ]office)\b/.test(t)) return "Onsite";
  return remoteQuery ? "Remote" : null;
}

const k = (n: number) => `$${Math.round(n / 1000)}k`;

/** One posting to a lead, or the reason it was left out. */
export function toLead(p: Posting, profile: SearchProfile): Lead | { skip: Skip } {
  const m = matchGroup(p.title, profile.groups);
  if (!m) return { skip: "noMatch" };
  if (p.contractTime === "part_time") return { skip: "partTime" };
  const text = `${p.title}\n${p.description}`;
  if (profile.excludeContractors && (p.contractor || CONTRACTOR.test(text))) return { skip: "contractor" };
  const arrangement = p.arrangement ?? arrangementOf(text, false);
  if (p.remoteQuery && arrangement !== "Remote") return { skip: "notRemote" };
  if (!profile.allowTemporary && p.contractType === "contract") return { skip: "partTime" };

  const postedOn = p.created.slice(0, 10);
  const agency = p.agency ?? isAgency(p.company);
  const noc = guessNoc(p.title);

  // Salary: an estimate (not written in the posting) counts as not listed.
  const listed = !p.salaryPredicted && (p.salaryMin || p.salaryMax);
  const top = p.salaryMax || p.salaryMin || 0;
  let salaryNote: string | null = null;
  if (!listed) salaryNote = "Not listed";
  else if (top < profile.minSalary) salaryNote = `Below your ${k(profile.minSalary)} floor`;

  const employment = [p.contractType === "permanent" ? "Permanent" : p.contractType === "contract" ? "Contract" : null, p.contractTime === "full_time" ? "full-time" : null]
    .filter(Boolean).join(", ") || null;

  // Fit: priority tier, your skills in the posting, location, salary, direct employer, TEER.
  const skills = skillList(profile);
  const lower = norm(text);
  const hits = skills.filter((s) => lower.includes(norm(s))).slice(0, 6);
  let fit = { 1: 50, 2: 40, 3: 30 }[m.group.tier] ?? 30;
  fit += hits.length * 5;
  if (profile.city && norm(p.location).includes(norm(profile.city))) fit += 5;
  if (arrangement === "Remote" || arrangement === "Hybrid") fit += 3;
  if (listed && top >= profile.preferredSalary) fit += 7;
  else if (listed && top >= profile.minSalary) fit += 3;
  if (!agency) fit += 3;
  if (noc && Number(noc.teer) <= 3) fit += 5;
  if (p.contractType === "permanent") fit += 2;
  fit = Math.max(0, Math.min(100, fit));

  return {
    externalId: p.id,
    title: p.title.trim().slice(0, 160),
    company: (p.company || "Company not named").trim().slice(0, 120),
    location: p.location.slice(0, 120),
    arrangement,
    salaryMin: listed ? p.salaryMin ?? null : null,
    salaryMax: listed ? p.salaryMax ?? null : null,
    salaryNote,
    employment,
    postedOn,
    closesOn: p.closesOn && p.closesOn >= postedOn ? p.closesOn : closingDate(p.description, postedOn),
    url: p.url,
    agency,
    tier: m.group.tier,
    groupName: m.group.name,
    noc: noc?.noc ?? null,
    teer: noc?.teer ?? null,
    nocNote: noc ? noc.label : "PR fit unclear: duties decide the NOC",
    fit,
    fitNote: hits.length ? `Mentions ${hits.slice(0, 3).join(", ")}` : null,
    review: !listed || !!salaryNote || !noc || Number(noc.teer) > 3,
  };
}

export const fitLabel = (fit: number) => (fit >= 75 ? "High" : fit >= 55 ? "Good" : "Fair");

const roleKey = (t: string) => norm(t).replace(/\b(senior|sr|junior|jr|intermediate|lead|i{1,3}|1|2|3)\b/g, " ").replace(/\s+/g, " ").trim();
export const leadKey = (company: string, title: string) => `${normCompany(company)}|${roleKey(title)}`;

/** Two titles for the same job, give or take "Senior" or a level number. */
export function sameRole(a: string, b: string) {
  const x = roleKey(a), y = roleKey(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
}

export function appliedAlready(lead: { company: string; title: string }, apps: { company: string; role: string }[]) {
  return apps.some((a) => sameCompany(a.company, lead.company) && sameRole(a.role, lead.title));
}

/** One lead per job: the same posting often appears twice, from the employer and from an agency or board. */
export function dedupe(leads: Lead[]): Lead[] {
  const byKey = new Map<string, Lead>();
  for (const l of leads) {
    const key = leadKey(l.company, l.title);
    const had = byKey.get(key);
    if (!had || (had.agency && !l.agency) || (had.agency === l.agency && l.fit > had.fit)) byKey.set(key, l);
  }
  // An agency repost of a job a direct employer also posted (agency names the client in the title).
  return [...byKey.values()];
}
