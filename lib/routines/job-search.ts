import "server-only";
import { db, getSetting, setSetting } from "../db";
import { groqChat, groqEnabled } from "../groq";
import { addDays, diffDays, todayStr } from "../time";
import { PROFILE_KEY, parseProfile, skillList, type SearchProfile } from "./profile";
import { appliedAlready, dedupe, leadKey, toLead, type Lead, type Posting, type Skip } from "./leads";

// The daily job search: asks JSearch (Google for Jobs: LinkedIn, Indeed, Glassdoor and company
// sites) for recent postings for your role groups, in your city and remote across Canada, then
// keeps the ones that fit. The free plan allows 200 searches a month, so a run makes about 7:
// your priority-1 groups every day, and the other groups in turn.

const API = "https://jsearch.p.rapidapi.com/search-v2"; // the v5 search endpoint
const HOST = "jsearch.p.rapidapi.com";
export const QUOTA_KEY = "jobSearchQuota";
export const jsearchEnabled = () => !!process.env.JSEARCH_API_KEY;
const monthlyLimit = () => Math.max(1, Number(process.env.JSEARCH_MONTHLY_LIMIT) || 200);
const MAX_PER_RUN = 10;
// One search takes about 5–10 seconds, so a run makes them all at once, each with a time limit,
// to finish well inside Vercel's 60-second limit.
const SEARCH_TIMEOUT_MS = 25_000;

/** The fields of a JSearch job that the search uses. */
export type JSearchJob = {
  job_id: string; job_uid?: string | null; job_title?: string; employer_name?: string | null; job_publisher?: string | null;
  job_apply_link?: string | null; job_google_link?: string | null; job_description?: string | null;
  job_is_remote?: boolean | null; job_posted_at_datetime_utc?: string | null; job_posted_at_timestamp?: number | null;
  job_city?: string | null; job_state?: string | null; job_country?: string | null; job_location?: string | null;
  job_employment_type?: string | null; job_employment_types?: string[] | null;
  job_min_salary?: number | null; job_max_salary?: number | null; job_salary_period?: string | null; job_salary_currency?: string | null;
  job_offer_expiration_datetime_utc?: string | null;
  job_highlights?: { Qualifications?: string[]; Responsibilities?: string[] } | null;
};

const PER_YEAR: Record<string, number> = { HOUR: 2080, DAY: 260, WEEK: 52, MONTH: 12, YEAR: 1 };

/** A yearly salary range written in the description ("$96,000 - 108,000", "78,000 CAD - 122,850 CAD", "$90k–$110k"). */
export function salaryFromText(text: string): { min: number; max: number } | null {
  if (/\b(USD|US\$)/.test(text) && !/\bCAD\b/.test(text)) return null;
  const amount = String.raw`\$?\s?(\d{2,3}(?:,\d{3})|\d{2,3}\s?[kK])(?:\.\d{2})?\s?(?:CAD)?`;
  const m = text.match(new RegExp(`${amount}\\s?(?:-|–|—|to)\\s?${amount}`));
  if (!m) return null;
  const value = (s: string) => (/k$/i.test(s.trim()) ? Number(s.replace(/[^\d]/g, "")) * 1000 : Number(s.replace(/[^\d]/g, "")));
  const min = value(m[1]);
  const max = value(m[2]);
  // Only plausible yearly pay; hourly ranges and other numbers are ignored.
  if (min < 20_000 || max > 500_000 || max < min) return null;
  return { min, max };
}

/** "Date Posted: 2026-04-02" in the description, when the date field is empty. */
const postedFromText = (text: string) => text.match(/date posted:?\s*(\d{4}-\d{2}-\d{2})/i)?.[1] ?? null;

const https = (u?: string | null) => (u && /^https:\/\//.test(u) ? u : "");

export function fromJSearch(j: JSearchJob, remoteQuery = false): Posting {
  const types = (j.job_employment_types?.length ? j.job_employment_types : j.job_employment_type ? j.job_employment_type.split(/[,\s]+/) : []).map((t) => t.toUpperCase().replace(/[^A-Z]/g, ""));
  const unit = PER_YEAR[(j.job_salary_period ?? "YEAR").toUpperCase()] ?? 1;
  // Only Canadian-dollar (or unlabelled) salaries are compared with your floor.
  const cad = !j.job_salary_currency || j.job_salary_currency.toUpperCase() === "CAD";
  const yearly = (n?: number | null) => (cad && n ? Math.round(n * unit) : null);
  const country = (j.job_country ?? "").toUpperCase();
  // A remote job based outside Canada usually can't hire from here.
  const arrangement = j.job_is_remote ? (country && country !== "CA" && country !== "CANADA" ? "Remote (outside Canada)" : "Remote") : null;
  const place = [j.job_city, j.job_state].filter(Boolean).join(", ") || j.job_location || "";
  const highlights = [...(j.job_highlights?.Qualifications ?? []), ...(j.job_highlights?.Responsibilities ?? [])].join("\n");
  const text = j.job_description ?? "";
  const posted = j.job_posted_at_datetime_utc || (j.job_posted_at_timestamp ? new Date(j.job_posted_at_timestamp * 1000).toISOString() : "") || postedFromText(text) || "";
  const written = j.job_min_salary || j.job_max_salary ? null : cad ? salaryFromText(text) : null;
  return {
    id: `js:${j.job_uid || j.job_id}`, // job_uid stays the same across searches; job_id doesn't
    title: (j.job_title ?? "").trim(),
    company: (j.employer_name ?? "").trim(),
    location: place || (arrangement === "Remote" ? "Remote, Canada" : ""),
    description: `${(j.job_description ?? "").slice(0, 5000)}\n${highlights}`.trim(),
    created: posted || new Date().toISOString(),
    url: https(j.job_apply_link) || https(j.job_google_link), // only https links are ever shown
    salaryMin: yearly(j.job_min_salary) ?? written?.min ?? null,
    salaryMax: yearly(j.job_max_salary) ?? written?.max ?? null,
    salaryPredicted: false,
    contractType: types.includes("CONTRACTOR") ? "contract" : null,
    contractTime: types.includes("FULLTIME") ? "full_time" : types.includes("PARTTIME") ? "part_time" : null,
    remoteQuery,
    arrangement,
    agency: null,
    closesOn: j.job_offer_expiration_datetime_utc?.slice(0, 10) ?? null,
  };
}

export type Query = { key: string; label: string; query: string; remote: boolean; daily: boolean };

/** Where each search left off: the next title for each group, and whose turn it is among the others. */
export type Rotation = Record<string, number>;
export const ROTATION_KEY = "jobSearchRotation";

export function parseRotation(raw: string): Rotation {
  try {
    const r = JSON.parse(raw) as Rotation;
    return r && typeof r === "object" && !Array.isArray(r) ? r : {};
  } catch {
    return {};
  }
}

const pick = <T,>(list: T[], n: number) => list[(Math.max(0, Math.floor(n)) || 0) % list.length];

/**
 * Every search the profile calls for, each one plain title like "Software Developer jobs in
 * Calgary, Alberta" (Google for Jobs also returns related titles). Each group searches the
 * title after the one it searched last time, so every title gets its turn, none skipped.
 * Priority-1 groups run every time; the rest take turns.
 */
export function allQueries(p: SearchProfile, rotation: Rotation = {}): Query[] {
  const place = [p.city, p.province].filter(Boolean).join(", ");
  const out: Query[] = [];
  const byTier = (t: number) => p.groups.filter((g) => g.tier === t && g.titles.length);
  for (const tier of [1, 2, 3]) {
    if (place) for (const g of byTier(tier)) {
      const key = `${g.name}|local`;
      const title = pick(g.titles, rotation[key] ?? 0);
      out.push({ key, label: `${title} in ${p.city || p.province}`, query: `${title} jobs in ${place}`, remote: false, daily: tier === 1 });
    }
    // Remote: one search per tier, going through all of that tier's titles.
    if (p.remoteCanada && tier <= 2 && byTier(tier).length) {
      const key = `tier${tier}|remote`;
      const title = pick(byTier(tier).flatMap((g) => g.titles), rotation[key] ?? 0);
      out.push({ key, label: `${title}, remote in Canada`, query: `${title} remote jobs in Canada`, remote: true, daily: tier === 1 });
    }
  }
  return out;
}

const POOL = "_turn";

/** The searches for one run: the priority-1 ones, then the others whose turn it is, up to the budget. */
export function plannedQueries(p: SearchProfile, budget: number, rotation: Rotation = {}): Query[] {
  const all = allQueries(p, rotation);
  const daily = all.filter((q) => q.daily).slice(0, budget);
  const pool = all.filter((q) => !q.daily);
  const slots = Math.min(pool.length, budget - daily.length);
  if (slots <= 0) return daily;
  const start = (rotation[POOL] ?? 0) % pool.length;
  return [...daily, ...Array.from({ length: slots }, (_, i) => pool[(start + i) % pool.length])];
}

/** After a run: each searched group moves to its next title, and the turn passes on. */
export function advanceRotation(p: SearchProfile, rotation: Rotation, searched: Query[]): Rotation {
  const next: Rotation = { ...rotation };
  for (const q of searched) next[q.key] = (next[q.key] ?? 0) + 1;
  const poolSize = allQueries(p, rotation).filter((q) => !q.daily).length;
  const turns = searched.filter((q) => !q.daily).length;
  if (poolSize) next[POOL] = ((next[POOL] ?? 0) + turns) % poolSize;
  return next;
}

export type Quota = { remaining: number; limit: number; resetsOn: string | null; checkedOn: string };

export function parseQuota(raw: string): Quota | null {
  try {
    const q = JSON.parse(raw) as Quota;
    return typeof q.remaining === "number" && typeof q.limit === "number" ? q : null;
  } catch {
    return null;
  }
}

const nextMonth = (today: string) => `${addDays(`${today.slice(0, 7)}-28`, 4).slice(0, 7)}-01`;

/** Searches left now: the saved count, or a full month once the reset date has passed. */
export function currentQuota(q: Quota | null, today: string): Quota {
  if (!q || (q.resetsOn && q.resetsOn <= today) || (!q.resetsOn && q.checkedOn.slice(0, 7) !== today.slice(0, 7))) {
    return { remaining: monthlyLimit(), limit: monthlyLimit(), resetsOn: q?.resetsOn && q.resetsOn > today ? q.resetsOn : nextMonth(today), checkedOn: today };
  }
  return q;
}

/** How many searches one run may make: what's left, spread over the search days before it renews. */
export function searchesPerRun(q: Quota, today: string) {
  const days = q.resetsOn ? Math.max(1, diffDays(today, q.resetsOn)) : 30;
  const runsLeft = Math.max(1, Math.ceil((days * 6) / 7));
  return Math.max(0, Math.min(MAX_PER_RUN, Math.floor(q.remaining / runsLeft)));
}

function quotaFrom(h: Headers, fallback: Quota, today: string): Quota {
  const n = (k: string) => { const v = h.get(k); return v === null || v === "" || Number.isNaN(Number(v)) ? null : Number(v); };
  const remaining = n("x-ratelimit-requests-remaining");
  if (remaining === null) return fallback;
  const reset = n("x-ratelimit-requests-reset"); // seconds until the monthly count resets
  return {
    remaining,
    limit: n("x-ratelimit-requests-limit") ?? fallback.limit,
    resetsOn: reset !== null ? todayStr(new Date(Date.now() + reset * 1000)) : fallback.resetsOn,
    checkedOn: today,
  };
}

async function search(q: Query, fetcher: typeof fetch) {
  // JSearch v5 parameters. One page (up to 10 jobs) costs one search.
  const params = new URLSearchParams({ query: q.query, num_pages: "1", country: "ca", date_posted: "3days" });
  if (q.remote) params.set("work_from_home", "true");
  let res: Response;
  try {
    res = await fetcher(`${API}?${params}`, {
      headers: { "X-RapidAPI-Key": process.env.JSEARCH_API_KEY ?? "", "X-RapidAPI-Host": HOST },
      cache: "no-store",
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    });
  } catch (e) {
    if ((e as Error).name === "TimeoutError" || (e as Error).name === "AbortError") throw new Error(`JSearch took too long for "${q.label}".`);
    throw e;
  }
  if (res.status === 401 || res.status === 403) throw new Error("JSearch refused the key. Check JSEARCH_API_KEY in Vercel and that you're subscribed to JSearch's Basic plan on RapidAPI.");
  if (res.status === 429) throw new Error("This month's free JSearch searches are used up. The search starts again when they renew.");
  if (!res.ok) {
    let why = "";
    try {
      const e = (await res.json()) as { message?: string; error?: { message?: string } | string };
      why = String((typeof e.error === "string" ? e.error : e.error?.message) || e.message || "").slice(0, 140);
    } catch {}
    throw new Error(`JSearch returned ${res.status} for "${q.label}"${why ? `: ${why}` : ""}.`);
  }
  const body = (await res.json()) as { status?: string; data?: JSearchJob[] | { jobs?: JSearchJob[] } };
  const jobs = Array.isArray(body.data) ? body.data : body.data?.jobs ?? [];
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
  searchesLeft: number | null;
};

export async function runJobSearch(ownerId: string, fetcher: typeof fetch = fetch): Promise<SearchSummary> {
  if (!jsearchEnabled()) throw new Error("Add JSEARCH_API_KEY in Vercel to turn on the job search.");
  const today = todayStr();
  const [profile, saved, rotation] = await Promise.all([
    getSetting(ownerId, PROFILE_KEY, "").then(parseProfile),
    getSetting(ownerId, QUOTA_KEY, "").then(parseQuota),
    getSetting(ownerId, ROTATION_KEY, "").then(parseRotation),
  ]);
  let quota = currentQuota(saved, today);
  const budget = searchesPerRun(quota, today);
  if (budget < 1) throw new Error(`This month's free JSearch searches are used up${quota.resetsOn ? ` until ${quota.resetsOn}` : ""}. The search starts again when they renew.`);
  const queries = plannedQueries(profile, budget, rotation);

  const postings = new Map<string, Posting>();
  const errors: string[] = [];
  let made = 0;
  const results = await Promise.allSettled(queries.map((q) => search(q, fetcher)));
  results.forEach((r, i) => {
    if (r.status === "rejected") {
      const msg = (r.reason as Error).message;
      errors.push(msg);
      if (/used up/.test(msg)) quota = { ...quota, remaining: 0, checkedOn: today };
      return;
    }
    made++;
    const { jobs, headers } = r.value;
    const next = quotaFrom(headers, { ...quota, remaining: Math.max(0, quota.remaining - 1), checkedOn: today }, today);
    // Answers arrive together, so keep the lowest count left that any of them reported.
    quota = next.remaining <= quota.remaining ? next : { ...quota, remaining: Math.max(0, quota.remaining - 1) };
    // Found by both searches: keep the local one, which doesn't have to be remote.
    for (const j of jobs) {
      if (!j?.job_id && !j?.job_uid) continue;
      const p = fromJSearch(j, queries[i].remote);
      if (!postings.has(p.id) || (postings.get(p.id)!.remoteQuery && !p.remoteQuery)) postings.set(p.id, p);
    }
  });
  await setSetting(ownerId, QUOTA_KEY, JSON.stringify(quota));
  // Searches that answered move on; one that failed tries the same title next time.
  const answered = queries.filter((_, i) => results[i].status === "fulfilled");
  await setSetting(ownerId, ROTATION_KEY, JSON.stringify(advanceRotation(profile, rotation, answered)));
  if (errors.length && !made) throw new Error(errors[0]);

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
  const oldest = addDays(today, -profile.maxDays);
  let applied = 0;
  const fresh = unique.filter((l) => {
    if (l.postedOn < oldest) { skips.noMatch++; return false; }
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
    skipped: skips.noMatch + skips.partTime + skips.contractor + skips.notRemote, queries: made, errors: [...new Set(errors)],
    searchesLeft: quota.remaining,
  };
}
