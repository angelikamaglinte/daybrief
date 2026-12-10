// Weekly admin review and Sunday check-in: pure parts (sorting mail, counting the week).
import type { Mail } from "../google-parse";
import { needsAttention } from "../google-parse";
import { ATS_DOMAINS, BOARDS, classify, domainOf, platformOf } from "../job-mail";
import { addDays, diffDays, dow, fmtDate } from "../time";

export type ReviewMail = Mail & { labels: string[] };

export const CATEGORY_ORDER = ["Job search", "Immigration & PR", "Work & invoices", "Bills & money", "Personal & other", "Updates & notifications", "Newsletters & promos"] as const;
export type Category = (typeof CATEGORY_ORDER)[number];

const IMMIGRATION = /\b(ircc|immigration|cic\.gc|permanent resid\w*|work permit|pgwp|express entry|biometric\w*|aaip|alberta advantage|celpip|ielts|\bwes\b|eca|citizenship|visa)\b/i;
const WORK = /\b(timesheet|quickbooks|intuit|invoice|payroll|pay ?stub|contract renewal|purchase order)\b/i;
const MONEY = /\b(bill|payment|receipt|statement|bank|interac|e-?transfer|credit card|cra|tax\w*|rent|insurance|order #|order confirmation|refund|subscription|renewal)\b/i;
const JOB = /\b(application|applied|interview|job|position|role|recruit\w*|candidate|hiring|offer letter|assessment)\b/i;

export function categorize(m: ReviewMail): Category {
  const text = `${m.subject} ${m.snippet}`;
  const domain = domainOf(m.from);
  const board = BOARDS.has(platformOf(m.from));
  const ats = ATS_DOMAINS.some((a) => domain === a || domain.endsWith(`.${a}`));
  if (IMMIGRATION.test(text) || /\b(cic|ircc)\.gc\.ca$|canada\.ca$/.test(domain)) return "Immigration & PR";
  if (ats || classify({ subject: m.subject, text: m.snippet }) !== "other" || (!m.bulk && JOB.test(m.subject))) return "Job search";
  if (board && !m.labels.includes("CATEGORY_PROMOTIONS")) return "Job search";
  if (WORK.test(text)) return "Work & invoices";
  if (MONEY.test(text) && !m.labels.includes("CATEGORY_PROMOTIONS")) return "Bills & money";
  if (m.labels.some((l) => ["CATEGORY_PROMOTIONS", "CATEGORY_SOCIAL", "CATEGORY_FORUMS"].includes(l)) || m.bulk) return "Newsletters & promos";
  if (m.labels.includes("CATEGORY_UPDATES")) return "Updates & notifications";
  return "Personal & other";
}

export function countCategories(mails: ReviewMail[]) {
  const counts = new Map<Category, number>();
  for (const m of mails) counts.set(categorize(m), (counts.get(categorize(m)) ?? 0) + 1);
  return CATEGORY_ORDER.map((name) => ({ name, count: counts.get(name) ?? 0 })).filter((c) => c.count > 0);
}

/** Mail from real people that may need something from you: one per thread, newest first. */
export function waitingCandidates(mails: ReviewMail[], me: string) {
  const real = new Set(needsAttention(mails).map((m) => m.id));
  const people = mails.filter((m) => real.has(m.id)).filter(
    (m) => m.from.toLowerCase() !== me.toLowerCase() && m.labels.includes("INBOX") && !m.labels.some((l) => ["CATEGORY_PROMOTIONS", "CATEGORY_SOCIAL", "CATEGORY_FORUMS"].includes(l))
  );
  const byThread = new Map<string, ReviewMail>();
  for (const m of people.sort((a, b) => b.date.localeCompare(a.date))) if (!byThread.has(m.threadId)) byThread.set(m.threadId, m);
  return [...byThread.values()];
}

export type WaitingItem = { key: string; title: string; detail: string; category: string; link: string };

export function taskCategoryFor(c: Category): string {
  return c === "Job search" ? "Job search" : c === "Immigration & PR" ? "PR" : c === "Work & invoices" ? "Work" : c === "Bills & money" ? "Money" : "Personal";
}

/** Without AI: "Reply to Sam Carter: Interview confirmation". */
export function fallbackItem(m: ReviewMail, today: string): WaitingItem {
  const days = diffDays(m.date.slice(0, 10), today);
  return {
    key: m.threadId,
    title: `Reply to ${m.fromName}: ${m.subject}`.slice(0, 140),
    detail: `${fmtDate(m.date.slice(0, 10), { month: "short", day: "numeric" })}${days >= 2 ? `, no reply after ${days} days` : ""}`,
    category: taskCategoryFor(categorize(m)),
    link: m.link,
  };
}

/* ---------- Sunday check-in ---------- */

type App = { company: string; role: string; appliedOn: string; status: string; firstReplyOn: string | null; statusOn: string | null; needsCheck: boolean };

export function weekOf(today: string) {
  const start = addDays(today, -((dow(today) + 6) % 7)); // Monday
  return { start, end: addDays(start, 6) };
}

export function checkinStats(apps: App[], today: string, goal: number) {
  const { start, end } = weekOf(today);
  const inWeek = apps.filter((a) => a.appliedOn >= start && a.appliedOn <= end);
  const lastWeek = apps.filter((a) => a.appliedOn >= addDays(start, -7) && a.appliedOn < start).length;
  const perDay = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, i);
    return { day: d, count: inWeek.filter((a) => a.appliedOn === d).length };
  });
  const followUps = apps
    .filter((a) => a.status === "Applied" && !a.firstReplyOn && !a.needsCheck)
    .map((a) => ({ a, days: diffDays(a.appliedOn, today) }))
    .filter((x) => x.days >= 7 && x.days <= 21)
    .sort((x, y) => y.days - x.days)
    .slice(0, 5)
    .map(({ a, days }) => ({ key: `fu:${a.company}:${a.role}`, title: `Follow up: ${a.company}, ${a.role}`, detail: `Applied ${fmtDate(a.appliedOn, { month: "short", day: "numeric" })}, no reply after ${days} days` }));
  const interviews = apps
    .filter((a) => a.status === "Interview" && a.statusOn && diffDays(a.statusOn, today) <= 10)
    .slice(0, 3)
    .map((a) => ({ key: `iv:${a.company}:${a.role}`, title: `Thank-you or next steps: ${a.company}`, detail: `Interview stage since ${fmtDate(a.statusOn!, { month: "short", day: "numeric" })}` }));
  return { week: { start, end }, count: inWeek.length, goal, lastWeek, perDay, followUps: [...interviews, ...followUps] };
}

/** Without AI: three plain priorities from the numbers. */
export function fallbackPriorities(s: ReturnType<typeof checkinStats>, savedLeads: number, closingSoon: number) {
  const out: string[] = [];
  const left = Math.max(0, s.goal - s.count);
  if (savedLeads) out.push(`Apply to your ${savedLeads} saved lead${savedLeads === 1 ? "" : "s"}${closingSoon ? ` (${closingSoon} close this week)` : ""}.`);
  out.push(left ? `${left} more application${left === 1 ? "" : "s"} reaches your goal of ${s.goal}.` : `You reached your goal of ${s.goal}. Keep the same pace next week.`);
  if (s.followUps.length) out.push(`Send ${s.followUps.length} follow-up${s.followUps.length === 1 ? "" : "s"} to companies that haven't replied.`);
  if (out.length < 3) out.push(s.count >= s.lastWeek ? `Up from ${s.lastWeek} last week.` : `Last week you sent ${s.lastWeek}; plan time on weekday mornings to catch up.`);
  return out.slice(0, 3);
}
