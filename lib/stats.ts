import type { JobApplication, WorkPeriod } from "@prisma/client";
import { addDays, diffDays, todayStr, weekStart } from "./time";

export const STATUSES = ["Applied", "Screening", "Interview", "Offer", "Rejected", "No response"] as const;
export const SOURCES = ["LinkedIn", "Indeed", "Glassdoor", "Greenhouse", "Lever", "Workday", "Ashby", "iCIMS", "SmartRecruiters", "Company site", "Referral", "Recruiter", "Job Bank", "Other"] as const;

const REPLIED = new Set(["Screening", "Interview", "Offer", "Rejected"]);
const INTERVIEWED = new Set(["Interview", "Offer"]);
/** The company answered in some way: a screen, an interview, an offer or a rejection. */
export const replied = (a: Pick<JobApplication, "status" | "firstReplyOn">) => REPLIED.has(a.status) || !!a.firstReplyOn;
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

export function jobStats(apps: JobApplication[], today = todayStr()) {
  const ws = weekStart(today);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(ws, i);
    return { day: d, count: apps.filter((a) => a.appliedOn === d).length };
  });
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const s = addDays(ws, -7 * (11 - i));
    const e = addDays(s, 7);
    return { start: s, count: apps.filter((a) => a.appliedOn >= s && a.appliedOn < e).length };
  });
  const last30 = apps.filter((a) => diffDays(a.appliedOn, today) < 30 && a.appliedOn <= today);
  const repliedApps = apps.filter(replied);
  const interviews = apps.filter((a) => INTERVIEWED.has(a.status)).length;
  const offers = apps.filter((a) => a.status === "Offer").length;
  const waits = apps.filter((a) => a.firstReplyOn).map((a) => diffDays(a.appliedOn, a.firstReplyOn!)).filter((n) => n >= 0);
  const byStatus = STATUSES.map((s) => ({ label: s, count: apps.filter((a) => a.status === s).length }));

  const plat = new Map<string, { count: number; replies: number; interviews: number }>();
  for (const a of apps) {
    const r = plat.get(a.source) ?? { count: 0, replies: 0, interviews: 0 };
    r.count++;
    if (replied(a)) r.replies++;
    if (INTERVIEWED.has(a.status)) r.interviews++;
    plat.set(a.source, r);
  }
  const byPlatform = [...plat].map(([label, r]) => ({ label, ...r, replyRate: pct(r.replies, r.count) })).sort((a, b) => b.count - a.count);
  const bySource = byPlatform.map(({ label, count }) => ({ label, count }));

  return {
    today: apps.filter((a) => a.appliedOn === today).length,
    thisWeek: week.reduce((n, d) => n + d.count, 0),
    last30: last30.length,
    total: apps.length,
    replies: repliedApps.length,
    interviews,
    offers,
    responseRate: pct(repliedApps.length, apps.length),
    interviewRate: pct(interviews, apps.length),
    avgReplyDays: waits.length ? Math.round(waits.reduce((a, b) => a + b, 0) / waits.length) : null,
    prShare: pct(apps.filter((a) => a.prEligible).length, apps.length),
    needsCheck: apps.filter((a) => a.needsCheck).length,
    funnel: [
      { label: "Applied", count: apps.length },
      { label: "Heard back", count: repliedApps.length },
      { label: "Interviewed", count: interviews },
      { label: "Offer", count: offers },
    ],
    week, weeks, byStatus, bySource, byPlatform,
  };
}

// Canadian Experience Class: 1,560 hours of skilled (TEER 0-3) paid work in Canada
// within the last 3 years. At most 30 hours a week count. Self-employment and work
// done while a full-time student do not count.
export const CEC_TARGET = 1560;

export function cecHours(periods: WorkPeriod[], today = todayStr()) {
  const windowStart = addDays(today, -365 * 3);
  let total = 0;
  let ratePerWeek = 0;
  const rows = periods.map((p) => {
    const qualifies = !p.selfEmployed && !p.student && ["0", "1", "2", "3"].includes(p.teer);
    const s = p.start > windowStart ? p.start : windowStart;
    const e = p.end && p.end < today ? p.end : today;
    const days = Math.max(0, diffDays(s, e) + 1);
    const hours = qualifies ? Math.round((days / 7) * Math.min(p.hoursPerWeek, 30)) : 0;
    total += hours;
    if (qualifies && (!p.end || p.end >= today)) ratePerWeek += Math.min(p.hoursPerWeek, 30);
    return { ...p, qualifies, hours };
  });
  const remaining = Math.max(0, CEC_TARGET - total);
  const eta = remaining === 0 ? today : ratePerWeek > 0 ? addDays(today, Math.ceil((remaining / ratePerWeek) * 7)) : null;
  return { rows, total, remaining, eta, pct: Math.min(100, Math.round((total / CEC_TARGET) * 100)) };
}
