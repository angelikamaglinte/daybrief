import "server-only";
import { db, getSetting, setSetting } from "../db";
import { groqChat, groqEnabled } from "../groq";
import { addDays, diffDays, todayStr } from "../time";
import { PROFILE_KEY, parseProfile, skillList, type SearchProfile } from "./profile";
import { appliedAlready, dedupe, leadKey, toLead, type Lead, type Posting, type Skip } from "./leads";

// The daily job search: asks Fantastic.jobs for new postings that match the titles in your
// search profile, in your province and remote across Canada, then keeps the ones that fit.
// Fantastic.jobs indexes LinkedIn and about 60 applicant-tracking systems (company career pages).

const API = "https://data.fantastic.jobs/v1";
export const QUOTA_KEY = "jobSearchQuota";
export const fantasticEnabled = () => !!process.env.FANTASTIC_JOBS_API_KEY;

/** The fields of an active-ats / active-jb job that the search uses. */
export type FantasticJob = {
  id: number | string; title?: string; organization?: string | null; url?: string; source?: string;
  date_posted?: string | null; date_created?: string; date_valid_through?: string | null;
  locations_normalized?: string[] | null; location_type?: string | null;
  employment_type?: string[] | null; ai_employment_type?: string[] | null;
  ai_work_arrangement?: string | null; ai_remote_location_normalized?: string[] | null; ai_remote_location?: string[] | null;
  ai_salary_currency?: string | null; ai_salary_value?: number | null; ai_salary_min_value?: number | null; ai_salary_max_value?: number | null; ai_salary_unit_text?: string | null;
  ai_key_skills?: string[] | null; ai_keywords?: string[] | null; ai_requirements_summary?: string | null;
  org_linkedin_recruitment_agency_derived?: boolean | null;
};

const PER_YEAR: Record<string, number> = { HOUR: 2080, DAY: 260, WEEK: 52, MONTH: 12, YEAR: 1 };
const ARRANGEMENT: Record<string, string> = { "Remote Solely": "Remote", "Remote OK": "Remote", Hybrid: "Hybrid", "On-site": "Onsite" };

/** Remote jobs are sometimes open only to people in one region; this checks Canada (or your province) is allowed. */
function remoteOpenTo(j: FantasticJob, province: string) {
  const where = j.ai_remote_location_normalized ?? j.ai_remote_location;
  if (!where?.length) return true;
  return where.some((w) => w.trim() === "Canada" || (!!province && w.includes(province)));
}

export function fromFantastic(j: FantasticJob, remoteQuery = false, province = ""): Posting {
  const types = j.ai_employment_type?.length ? j.ai_employment_type : (j.employment_type ?? []).map((t) => t.toUpperCase().replace(/[\s-]+/g, "_"));
  const unit = PER_YEAR[(j.ai_salary_unit_text ?? "YEAR").toUpperCase()] ?? 1;
  // Only Canadian-dollar (or unlabelled) salaries are compared with your floor.
  const cad = !j.ai_salary_currency || j.ai_salary_currency === "CAD";
  const yearly = (n?: number | null) => (cad && n ? Math.round(n * unit) : null);
  let arrangement = j.ai_work_arrangement ? ARRANGEMENT[j.ai_work_arrangement] ?? null : j.location_type === "TELECOMMUTE" ? "Remote" : null;
  // A remote job open only to, say, Ontario residents isn't remote for you.
  if (remoteQuery && arrangement === "Remote" && !remoteOpenTo(j, province)) arrangement = "Remote (region-locked)";
  const description = [j.ai_requirements_summary, (j.ai_key_skills ?? []).join(", "), (j.ai_keywords ?? []).join(", ")].filter(Boolean).join("\n");
  return {
    id: `fj:${j.id}`,
    title: (j.title ?? "").trim(),
    company: (j.organization ?? "").trim(),
    location: (j.locations_normalized ?? []).slice(0, 2).join(" / ") || (arrangement === "Remote" ? "Remote, Canada" : ""),
    description,
    created: j.date_posted || j.date_created || new Date().toISOString(),
    url: /^https:\/\//.test(j.url ?? "") ? j.url! : "", // only https links are ever shown
    salaryMin: yearly(j.ai_salary_min_value ?? j.ai_salary_value),
    salaryMax: yearly(j.ai_salary_max_value ?? j.ai_salary_value),
    salaryPredicted: false,
    contractType: types.includes("TEMPORARY") || types.includes("CONTRACTOR") ? "contract" : null,
    contractTime: types.includes("FULL_TIME") ? "full_time" : types.includes("PART_TIME") ? "part_time" : null,
    remoteQuery,
    arrangement,
    contractor: types.length > 0 && types.every((t) => t === "CONTRACTOR"),
    agency: j.org_linkedin_recruitment_agency_derived ?? null,
    closesOn: j.date_valid_through?.slice(0, 10) ?? null,
  };
}

/** A title as a phrase for title_advanced: 'software developer'. Operator characters are dropped. */
const phrase = (t: string) => {
  const w = t.toLowerCase().replace(/\.net\b/g, " net ").replace(/[^a-z0-9]+/g, " ").trim();
  return w ? (w.includes(" ") ? `'${w}'` : w) : "";
};

/** One Boolean title search covering every title in the given tiers. */
export function titleQuery(p: SearchProfile, maxTier = 3) {
  const all = p.groups.filter((g) => g.tier <= maxTier).flatMap((g) => g.titles.map(phrase)).filter(Boolean);
  return [...new Set(all)].join(" | ").slice(0, 8000);
}

export type Query = { name: string; endpoint: "active-jb" | "active-ats"; remote: boolean; share: number; params: Record<string, string> };

/** The searches one run makes: LinkedIn and company career pages in your province, and LinkedIn remote across Canada. */
export function plannedQueries(p: SearchProfile): Query[] {
  const place = p.province || p.city;
  const out: Query[] = [];
  if (place) {
    out.push({ name: "LinkedIn", endpoint: "active-jb", remote: false, share: 0.4, params: { location_advanced: phrase(place), title_advanced: titleQuery(p), exclude_ats_duplicate: "true" } });
    out.push({ name: "Company career pages", endpoint: "active-ats", remote: false, share: 0.25, params: { location_advanced: phrase(place), title_advanced: titleQuery(p), include_basic_organization_details: "true" } });
  }
  if (p.remoteCanada) {
    out.push({ name: "Remote in Canada", endpoint: "active-jb", remote: true, share: 0.35, params: { location: "Canada", title_advanced: titleQuery(p, 2), ai_work_arrangement: "Remote Solely,Remote OK", exclude_ats_duplicate: "true" } });
  }
  const total = out.reduce((n, q) => n + q.share, 0) || 1;
  return out.map((q) => ({ ...q, share: q.share / total }));
}

export type Quota = { jobsRemaining: number; jobsLimit: number; requestsRemaining: number | null; resetsOn: string | null; checkedOn: string };

export function parseQuota(raw: string): Quota | null {
  try {
    const q = JSON.parse(raw) as Quota;
    return typeof q.jobsRemaining === "number" ? q : null;
  } catch {
    return null;
  }
}

const DEFAULT_PER_RUN = 18;

/**
 * How many jobs one run may take. Every job returned uses a credit, so the credits left are
 * spread over the search days before they renew (the search runs about six days a week).
 */
export function jobsPerRun(q: Quota | null, today: string) {
  if (!q) return DEFAULT_PER_RUN;
  if (q.resetsOn && q.resetsOn <= today) return DEFAULT_PER_RUN; // renewed since we last looked
  const days = q.resetsOn ? Math.max(1, diffDays(today, q.resetsOn)) : 30;
  const runsLeft = Math.max(1, Math.ceil((days * 6) / 7));
  return Math.max(0, Math.min(300, Math.floor(q.jobsRemaining / runsLeft)));
}

function quotaFrom(h: Headers, today: string): Quota | null {
  const n = (k: string) => { const v = h.get(k); return v === null || v === "" || Number.isNaN(Number(v)) ? null : Number(v); };
  const jobsRemaining = n("x-api-jobs-remaining");
  if (jobsRemaining === null) return null;
  const reset = h.get("x-api-next-billing-date");
  return { jobsRemaining, jobsLimit: n("x-api-jobs-limit") ?? jobsRemaining, requestsRemaining: n("x-api-requests-remaining"), resetsOn: reset ? reset.slice(0, 10) : null, checkedOn: today };
}

async function problem(res: Response) {
  try {
    const j = (await res.json()) as { detail?: string; title?: string; message?: string };
    return String(j.detail || j.message || j.title || "").slice(0, 160);
  } catch {
    return "";
  }
}

async function search(q: Query, base: Record<string, string>, limit: number, fetcher: typeof fetch) {
  const params = new URLSearchParams({ ...base, ...q.params, limit: String(limit) });
  const res = await fetcher(`${API}/${q.endpoint}?${params}`, {
    headers: { Authorization: `Bearer ${process.env.FANTASTIC_JOBS_API_KEY ?? ""}` },
    cache: "no-store",
  });
  if (res.status === 401 || res.status === 403) throw new Error("Fantastic.jobs refused the API key. Check FANTASTIC_JOBS_API_KEY in Vercel.");
  if (res.status === 429) throw new Error("Fantastic.jobs credits or rate limit reached. The search will try again next time.");
  if (res.status === 400) throw new Error(`Fantastic.jobs couldn't read the ${q.name} search${(await problem(res)).replace(/^(.)/, ": $1")}`);
  if (!res.ok) throw new Error(`Fantastic.jobs returned ${res.status} for the ${q.name} search.`);
  const body = (await res.json()) as FantasticJob[] | { jobs?: FantasticJob[]; data?: FantasticJob[] };
  const jobs = Array.isArray(body) ? body : body.jobs ?? body.data ?? [];
  return { jobs, headers: res.headers };
}

/** Better NOC guesses and fit notes from the posting's duties, when Groq is set up. */
async function refineWithAi(leads: Lead[], postings: Map<string, Posting>, p: SearchProfile) {
  if (!groqEnabled() || !leads.length) return;
  const items = leads.slice(0, 30).map((l) => ({ id: l.externalId, title: l.title, company: l.company, duties: (postings.get(l.externalId)?.description ?? "").slice(0, 600) }));
  try {
    const out = await groqChat(
      `You help a job seeker in Alberta, Canada who wants permanent residency. For each posting, give the most likely NOC 2021 code (5 digits) and its TEER (0-5) based on the duties, a fit score 0-100 for someone with these skills: ${skillList(p).join(", ")}, and a reason of at most 12 words. If the duties are too vague to pick a NOC, use null. Reply as JSON: {"leads":[{"id":"","noc":"21232","teer":"1","fit":70,"why":""}]}`,
      JSON.stringify(items),
      true
    );
    const parsed = JSON.parse(out) as { leads?: { id?: string; noc?: string | null; teer?: string | number | null; fit?: number; why?: string }[] };
    const byId = new Map(leads.map((l) => [l.externalId, l]));
    for (const r of parsed.leads ?? []) {
      const l = r.id ? byId.get(r.id) : undefined;
      if (!l) continue;
      const noc = String(r.noc ?? "");
      const teer = String(r.teer ?? "");
      if (/^\d{5}$/.test(noc) && /^[0-5]$/.test(teer)) {
        Object.assign(l, { noc, teer, nocNote: "AI guess from the duties" });
        if (!l.salaryNote) l.review = Number(teer) > 3;
      }
      if (typeof r.fit === "number" && r.fit >= 0 && r.fit <= 100) l.fit = Math.round((l.fit + r.fit) / 2);
      if (r.why) l.fitNote = String(r.why).slice(0, 120);
    }
  } catch {
    // The rule-based guesses stay.
  }
}

export type SearchSummary = {
  checked: number; added: number; duplicates: number; applied: number; skipped: number; queries: number; errors: string[];
  creditsUsed: number; creditsLeft: number | null;
};

export async function runJobSearch(ownerId: string, fetcher: typeof fetch = fetch): Promise<SearchSummary> {
  if (!fantasticEnabled()) throw new Error("Add FANTASTIC_JOBS_API_KEY in Vercel to turn on the job search.");
  const today = todayStr();
  const [profile, quota, lastRun] = await Promise.all([
    getSetting(ownerId, PROFILE_KEY, "").then(parseProfile),
    getSetting(ownerId, QUOTA_KEY, "").then(parseQuota),
    db.routineRun.findFirst({ where: { ownerId, kind: "jobSearch", status: "done" }, orderBy: { startedAt: "desc" }, select: { startedAt: true } }),
  ]);
  const queries = plannedQueries(profile);
  const budget = jobsPerRun(quota, today);
  if (budget < queries.length) {
    throw new Error(`Fantastic.jobs credits are nearly used up${quota?.resetsOn ? ` until ${quota.resetsOn}` : ""}. The search starts again when they renew.`);
  }

  // Only jobs indexed since the last search (with an hour of overlap for indexing delay),
  // and posted within your "posted in the last N days" setting.
  const week = Date.now() - 7 * 86_400_000;
  const since = Math.max(week, (lastRun?.startedAt.getTime() ?? 0) - 2 * 3_600_000);
  const base = {
    time_frame: "7d",
    date_created_gte: new Date(since).toISOString().slice(0, 19),
    date_posted_gte: `${addDays(today, -profile.maxDays)}T00:00:00`,
  };

  const postings = new Map<string, Posting>();
  const errors: string[] = [];
  let creditsUsed = 0;
  let latest: Quota | null = null;
  for (const q of queries) {
    const limit = Math.max(1, Math.floor(budget * q.share));
    try {
      let got;
      try {
        got = await search(q, base, limit, fetcher);
      } catch (e) {
        // A plan that doesn't allow the 7-day window or a date filter: fall back to the last 24 hours.
        if (!/couldn't read/.test((e as Error).message)) throw e;
        got = await search(q, { time_frame: "24h" }, limit, fetcher);
      }
      const { jobs, headers } = got;
      creditsUsed += Number(headers.get("x-api-jobs-this-request") ?? jobs.length) || 0;
      latest = quotaFrom(headers, today) ?? latest;
      // Found by both searches: keep the province one, which doesn't have to be remote.
      for (const j of jobs) {
        const p = fromFantastic(j, q.remote, profile.province);
        if (!postings.has(p.id) || (postings.get(p.id)!.remoteQuery && !p.remoteQuery)) postings.set(p.id, p);
      }
    } catch (e) {
      errors.push((e as Error).message);
      if (/refused|credits/.test((e as Error).message)) break; // the next searches would fail the same way
    }
  }
  if (latest) await setSetting(ownerId, QUOTA_KEY, JSON.stringify(latest));
  if (errors.length && !postings.size && errors.length === queries.length) throw new Error(errors[0]);
  if (errors.length && /refused/.test(errors[0]) && !postings.size) throw new Error(errors[0]);

  const skips: Record<Skip, number> = { noMatch: 0, partTime: 0, contractor: 0, notRemote: 0 };
  const leads: Lead[] = [];
  for (const p of postings.values()) {
    if (!p.url) continue;
    const r = toLead(p, profile);
    if ("skip" in r) skips[r.skip]++;
    else leads.push(r);
  }
  const unique = dedupe(leads);
  let duplicates = leads.length - unique.length;

  // Leave out what you've seen (any lead from the last 45 days) or applied to.
  const [known, apps] = await Promise.all([
    db.jobLead.findMany({ where: { ownerId, foundOn: { gte: addDays(today, -45) } }, select: { externalId: true, company: true, title: true } }),
    db.jobApplication.findMany({ where: { ownerId, appliedOn: { gte: addDays(today, -120) } }, select: { company: true, role: true } }),
  ]);
  const seenIds = new Set(known.map((l) => l.externalId));
  const seenKeys = new Set(known.map((l) => leadKey(l.company, l.title)));
  let applied = 0;
  const fresh = unique.filter((l) => {
    if (seenIds.has(l.externalId) || seenKeys.has(leadKey(l.company, l.title))) { duplicates++; return false; }
    if (appliedAlready(l, apps)) { applied++; return false; }
    return true;
  });

  await refineWithAi(fresh.sort((a, b) => a.tier - b.tier || b.fit - a.fit), postings, profile);
  if (fresh.length) await db.jobLead.createMany({ data: fresh.map((l) => ({ ...l, ownerId, foundOn: today })), skipDuplicates: true });
  // Old leads you never acted on fall away after three weeks.
  await db.jobLead.deleteMany({ where: { ownerId, status: "new", foundOn: { lt: addDays(today, -21) } } });

  return {
    checked: postings.size, added: fresh.length, duplicates, applied,
    skipped: skips.noMatch + skips.partTime + skips.contractor + skips.notRemote, queries: queries.length, errors: [...new Set(errors)],
    creditsUsed, creditsLeft: latest?.jobsRemaining ?? null,
  };
}
