// Example routine results for the public demo: leads, a weekly review and a check-in.
import type { Prisma } from "@prisma/client";
import { addDays, dow, startOfDay } from "./time";
import { parseProfile } from "./routines/profile";
import { toLead, type Posting } from "./routines/leads";
import { checkinStats, fallbackPriorities } from "./routines/review";
import { KINDS, ROUTINE_INFO } from "./routines/schedule";

type DemoApp = { company: string; role: string; appliedOn: string; status?: string; firstReplyOn?: string | null; statusOn?: string | null; needsCheck?: boolean };

const P = (n: number, title: string, company: string, location: string, daysAgo: number, today: string, extra: Partial<Posting> = {}): Posting => ({
  id: `demo:${n}`, title, company, location, created: `${addDays(today, -daysAgo)}T15:00:00Z`, url: "https://example.com/jobs",
  description: "", contractType: "permanent", contractTime: "full_time", ...extra,
});

export function demoRoutines(ownerId: string, today: string, apps: DemoApp[]) {
  const profile = parseProfile("");
  const postings: Posting[] = [
    P(1, "Software Developer", "Northwind Energy", "Calgary, Alberta", 0, today, { salaryMin: 85000, salaryMax: 100000, description: "Hybrid role building React and TypeScript apps on Node.js and PostgreSQL. Closing date: " + new Date(`${addDays(today, 14)}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" }) }),
    P(2, "AI Integration Engineer", "Prairie Analytics", "Canada", 1, today, { salaryMin: 95000, salaryMax: 115000, description: "Fully remote. Integrate LLM features into a Next.js product using TypeScript and REST APIs." }),
    P(3, "Business Systems Analyst", "Bowline Health", "Edmonton, Alberta", 2, today, { salaryMin: 75000, salaryMax: 88000, contractType: "contract", description: "12-month contract, onsite. Gather requirements and document workflows." }),
    P(4, "QA Analyst", "Chinook Logistics", "Calgary, Alberta", 3, today, { salaryMin: 68000, salaryMax: 78000, description: "Hybrid. Write test plans, automate checks with Playwright, Git." }),
    P(5, "Frontend Developer", "Talentlink Recruiting", "Calgary, Alberta", 1, today, { salaryMin: 80000, salaryMax: 92000, description: "Our client needs a React and Next.js developer. Hybrid, Tailwind CSS." }),
    P(6, "Application Support Analyst", "Foothills Credit Union", "Calgary, Alberta", 0, today, { description: "Onsite support for banking applications and SQL." }),
    P(7, "IT Project Coordinator", "Bluestem Group", "Red Deer, Alberta", 1, today, { salaryMin: 58000, salaryMax: 64000, description: "Onsite. Coordinate project schedules." }),
  ];
  const leads: Prisma.JobLeadCreateManyInput[] = postings.flatMap((p, i) => {
    const l = toLead(p, profile);
    if ("skip" in l) return [];
    return [{ ...l, ownerId, foundOn: addDays(today, -Math.min(i % 3, 1)), status: i === 4 ? "saved" : "new" }];
  });

  const routines: Prisma.RoutineCreateManyInput[] = KINDS.map((kind) => ({ ownerId, kind, days: ROUTINE_INFO[kind].days.join(","), time: ROUTINE_INFO[kind].time, lastRunOn: today }));

  const lastSat = addDays(today, -((dow(today) + 1) % 7) || -7);
  const lastSun = addDays(today, -(dow(today) || 7));
  const at = (day: string, hhmm: string) => new Date(startOfDay(day).replace("T00:00", `T${hhmm}`));
  const review = {
    mode: "weekend", from: addDays(lastSat, -7), to: lastSat, total: 143,
    categories: [
      { name: "Job search", count: 38 }, { name: "Immigration & PR", count: 5 }, { name: "Work & invoices", count: 9 },
      { name: "Bills & money", count: 12 }, { name: "Personal & other", count: 7 }, { name: "Newsletters & promos", count: 72 },
    ],
    waiting: [
      { key: "d1", title: "Confirm Thursday interview time with Sam", detail: "No reply after 2 days", category: "Job search", link: "https://mail.google.com/" },
      { key: "d2", title: "Send November invoice to Northwind", detail: "Asked 3 days ago", category: "Invoice", link: "https://mail.google.com/" },
      { key: "d3", title: "Tell Maple Property Mgmt about lease renewal", detail: "Due by the 15th", category: "Money", link: "https://mail.google.com/" },
    ],
  };
  const stats = checkinStats(apps.map((a) => ({ status: "Applied", firstReplyOn: null, statusOn: null, needsCheck: false, ...a })), lastSun, 10);
  const checkin = { ...stats, savedLeads: 1, closingSoon: 0, priorities: fallbackPriorities(stats, 1, 0), priorityBy: "rules" };
  const runs: Prisma.RoutineRunCreateManyInput[] = [
    { ownerId, kind: "jobSearch", status: "done", summary: `214 postings checked, ${leads.length} new, 31 seen before or duplicates, 2 already applied`, startedAt: at(today, "08:01"), finishedAt: at(today, "08:02") },
    { ownerId, kind: "careerCheckin", status: "done", summary: `${stats.count} of 10 applications, ${stats.followUps.length} follow-ups due`, data: JSON.stringify(checkin), startedAt: at(lastSun, "13:00"), finishedAt: at(lastSun, "13:01") },
    { ownerId, kind: "adminReview", status: "done", summary: "143 emails, 3 waiting on you", data: JSON.stringify(review), startedAt: at(lastSat, "08:00"), finishedAt: at(lastSat, "08:01") },
  ];
  return { leads, routines, runs };
}
