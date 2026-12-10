import "server-only";
import { db, getSetting } from "../db";
import { groqChat, groqEnabled } from "../groq";
import { addDays, todayStr } from "../time";
import { PROFILE_KEY, parseProfile, skillList, type SearchProfile } from "./profile";
import { appliedAlready, dedupe, groupKeywords, leadKey, toLead, type Lead, type Posting, type Skip } from "./leads";

// The daily job search: asks Adzuna (Canada) for recent postings for each role group in your
// search profile, then keeps the ones that fit. LinkedIn and Glassdoor have no public API.

export const adzunaEnabled = () => !!(process.env.ADZUNA_APP_ID && process.env.ADZUNA_APP_KEY);

type AdzunaJob = {
  id: string | number; title?: string; description?: string; created?: string; redirect_url?: string;
  company?: { display_name?: string }; location?: { display_name?: string };
  salary_min?: number; salary_max?: number; salary_is_predicted?: string | number;
  contract_type?: string; contract_time?: string;
};

const strip = (s = "") => s.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&#39;|&rsquo;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

export function fromAdzuna(j: AdzunaJob, remoteQuery = false): Posting {
  return {
    id: `adzuna:${j.id}`,
    title: strip(j.title),
    company: strip(j.company?.display_name),
    location: strip(j.location?.display_name),
    description: strip(j.description),
    created: j.created ?? new Date().toISOString(),
    url: /^https:\/\//.test(j.redirect_url ?? "") ? j.redirect_url! : "", // only https links are ever shown
    salaryMin: j.salary_min ? Math.round(j.salary_min) : null,
    salaryMax: j.salary_max ? Math.round(j.salary_max) : null,
    salaryPredicted: String(j.salary_is_predicted) === "1",
    contractType: j.contract_type ?? null,
    contractTime: j.contract_time ?? null,
    remoteQuery,
  };
}

export type Query = { group: string; what_or: string; where?: string; what_and?: string; remote: boolean };

/** The searches one run makes: each group in your province, and priority 1–2 groups remote across Canada. */
export function plannedQueries(p: SearchProfile): Query[] {
  const out: Query[] = [];
  for (const g of p.groups) {
    const what_or = groupKeywords(g).join(" ");
    if (p.province || p.city) out.push({ group: g.name, what_or, where: p.province || p.city, remote: false });
    if (p.remoteCanada && g.tier <= 2) out.push({ group: g.name, what_or, what_and: "remote", remote: true });
  }
  return out;
}

async function adzuna(q: Query, maxDays: number, fetcher: typeof fetch): Promise<Posting[]> {
  const params = new URLSearchParams({
    app_id: process.env.ADZUNA_APP_ID ?? "",
    app_key: process.env.ADZUNA_APP_KEY ?? "",
    results_per_page: "50",
    what_or: q.what_or,
    max_days_old: String(maxDays),
    sort_by: "date",
    "content-type": "application/json",
  });
  if (q.where) params.set("where", q.where);
  if (q.what_and) params.set("what_and", q.what_and);
  const res = await fetcher(`https://api.adzuna.com/v1/api/jobs/ca/search/1?${params}`, { cache: "no-store" });
  if (res.status === 401 || res.status === 403) throw new Error("Adzuna refused the API key. Check ADZUNA_APP_ID and ADZUNA_APP_KEY in Vercel.");
  if (res.status === 429) throw new Error("Adzuna's daily limit was reached. The search will try again tomorrow.");
  if (!res.ok) throw new Error(`Adzuna returned ${res.status}.`);
  const j = (await res.json()) as { results?: AdzunaJob[] };
  return (j.results ?? []).map((r) => fromAdzuna(r, q.remote));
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

export type SearchSummary = { checked: number; added: number; duplicates: number; applied: number; skipped: number; queries: number; errors: string[] };

export async function runJobSearch(ownerId: string, fetcher: typeof fetch = fetch): Promise<SearchSummary> {
  if (!adzunaEnabled()) throw new Error("Add ADZUNA_APP_ID and ADZUNA_APP_KEY in Vercel to turn on the job search (free key at developer.adzuna.com).");
  const profile = parseProfile(await getSetting(ownerId, PROFILE_KEY, ""));
  const today = todayStr();
  const queries = plannedQueries(profile);

  const postings = new Map<string, Posting>();
  const errors: string[] = [];
  // A few at a time: Adzuna's free key allows about 25 requests a minute.
  for (let i = 0; i < queries.length; i += 3) {
    const got = await Promise.allSettled(queries.slice(i, i + 3).map((q) => adzuna(q, profile.maxDays, fetcher)));
    for (const g of got) {
      if (g.status === "rejected") errors.push((g.reason as Error).message);
      // Found by both searches: keep the province one, which doesn't have to say "remote".
      else for (const p of g.value) if (!postings.has(p.id) || (postings.get(p.id)!.remoteQuery && !p.remoteQuery)) postings.set(p.id, p);
    }
    if (errors.length && errors.every((e) => /refused|limit/.test(e)) && !postings.size) throw new Error(errors[0]);
  }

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
  };
}
