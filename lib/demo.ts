// Made-up data for the public demo. Everything is relative to "today" so the demo always looks current.
import type { Prisma } from "@prisma/client";
import { addDays, dow, offsetFor } from "./time";
import { STARTER_PATHWAYS } from "./starters";
import { STARTER_RESOURCES } from "./resources";
import { DEFAULT_HABITS } from "./streaks";
import type { CalEvent, Mail } from "./google-parse";

const at = (day: string, hhmm: string) => `${day}T${hhmm}:00${offsetFor(day)}`;

function ev(id: string, day: string, start: string, end: string, title: string, extra: Partial<CalEvent> = {}): CalEvent {
  return { id, title, day, start: at(day, start), end: at(day, end), allDay: false, interview: false, ...extra };
}

export function demoEvents(today: string): CalEvent[] {
  const t1 = addDays(today, 1);
  return [
    ev("d1", today, "07:30", "08:00", "Morning run"),
    ev("d2", today, "09:00", "09:15", "Northwind stand-up", { meet: "https://meet.google.com/demo-standup" }),
    ev("d3", today, "10:30", "11:00", "Phone screen: Benevity, Frontend Developer", { interview: true, meet: "https://meet.google.com/demo-screen" }),
    ev("d4", today, "12:00", "13:00", "Lunch with Priya", { location: "Monogram Coffee, Calgary" }),
    ev("d5", today, "14:00", "16:00", "Focus: Northwind dashboard sprint"),
    ev("d6", today, "18:00", "19:00", "Gym"),
    ev("d7", t1, "09:00", "09:30", "Client check-in: Northwind"),
    ev("d8", t1, "11:00", "12:00", "Technical interview: Neo Financial", { interview: true }),
    ev("d9", t1, "15:30", "16:30", "Dentist", { location: "Kensington Dental" }),
    ev("d10", addDays(today, 3), "13:00", "14:00", "Panel interview: ATB Financial, Business Analyst", { interview: true }),
    ev("d11", addDays(today, 6), "10:00", "10:30", "Recruiter call: Helcim", { interview: true }),
  ];
}

function mail(id: string, hoursAgo: number, fromName: string, from: string, subject: string, snippet: string): Mail {
  return {
    id, threadId: id, from, fromName, subject, snippet, unread: true,
    date: new Date(Date.now() - hoursAgo * 3600_000).toISOString(),
    link: "https://mail.google.com/",
  };
}

export function demoMails(): Mail[] {
  return [
    mail("m1", 2, "Sam Carter", "sam.carter@example.com", "Interview confirmation: Frontend Developer", "Looking forward to chatting at 10:30. Could you confirm the best number to reach you?"),
    mail("m2", 5, "Jordan Lee", "jordan@northwind.example", "November invoice?", "Hi! Finance asked whether the November invoice is on its way. Thanks!"),
    mail("m3", 20, "Priya Shah", "priya@example.com", "Re: Lunch tomorrow?", "Still good for noon? I can book a table."),
    mail("m4", 30, "Maple Property Mgmt", "leasing@maple.example", "Lease renewal for January", "Please let us know by the 15th if you plan to renew."),
    mail("m5", 3, "LinkedIn", "no-reply@linkedin.example", "You appeared in 12 searches", "See who's looking at your profile."),
  ];
}

export function demoSeed(ownerId: string, today: string) {
  const friday = addDays(today, (5 - dow(today) + 7) % 7);
  const tasks: Prisma.TaskCreateManyInput[] = [
    { ownerId, title: "Send invoice: Northwind", category: "Invoice", due: addDays(today, -1), repeat: "monthly" },
    { ownerId, title: "Submit weekly timesheet on QuickBooks", category: "Timesheet", due: friday, repeat: "weekly" },
    { ownerId, title: "Prep STAR stories for Neo Financial interview", category: "Job search", due: today },
    { ownerId, title: "Book CELPIP test", category: "PR", due: addDays(today, 4) },
    { ownerId, title: "Renew car insurance", category: "Money", due: addDays(today, 6) },
    { ownerId, title: "Update portfolio case study", category: "Job search" },
    { ownerId, title: "Call mom", category: "Personal", done: true, lastDone: today },
  ];

  const roles = ["Frontend Developer", "Software Developer", "Business Analyst", "Web Developer", "Full Stack Developer", "Product Analyst", "QA Analyst", "Data Analyst"];
  const companies = ["Benevity", "Neo Financial", "ATB Financial", "Helcim", "Shopify", "Symend", "Mogo", "Arcurve", "Enverus", "Showpass", "Circle Cardiac", "Pason", "Vendasta", "Jobber", "Bird"];
  const sources = ["LinkedIn", "LinkedIn", "Greenhouse", "Indeed", "LinkedIn", "Workday", "Lever", "Indeed", "Company site", "Glassdoor"];
  const statuses = ["Applied", "Applied", "No response", "Screening", "Rejected", "Applied", "Interview"];
  const perWeek = [3, 5, 4, 6, 8, 5, 9, 7];
  const apps: Prisma.JobApplicationCreateManyInput[] = [];
  let n = 0;
  const thisMonday = addDays(today, -((dow(today) + 6) % 7));
  perWeek.forEach((count, w) => {
    const monday = addDays(thisMonday, -7 * (7 - w));
    for (let i = 0; i < count; i++) {
      const day = addDays(monday, i % 5);
      if (day > today) continue;
      const role = roles[n % roles.length];
      apps.push({
        ownerId, company: companies[n % companies.length], role, appliedOn: day,
        source: sources[n % sources.length],
        status: w >= 6 ? (n % 4 === 0 ? "Screening" : "Applied") : statuses[n % statuses.length],
        prEligible: !/QA/.test(role),
        noc: /Web|Frontend/.test(role) ? "21234" : /Developer/.test(role) ? "21232" : /QA/.test(role) ? null : "21222",
      });
      n++;
    }
  });
  // Make sure the companies with interviews on the calendar show the right status.
  for (const a of apps) {
    if (a.company === "Neo Financial" || a.company === "ATB Financial") a.status = "Interview";
  }
  // Replies arrive a few days after applying, as the Gmail sync would record them.
  apps.forEach((a, i) => {
    if (a.status && a.status !== "Applied" && a.status !== "No response") a.firstReplyOn = addDays(a.appliedOn, 2 + (i % 9)) > today ? today : addDays(a.appliedOn, 2 + (i % 9));
    a.statusOn = a.firstReplyOn ?? a.appliedOn;
  });
  // Two confirmations the reader couldn't fully parse, as they'd appear for a real account.
  const recent = apps.filter((a) => a.appliedOn >= addDays(today, -10));
  if (recent[0]) Object.assign(recent[0], { role: "Unknown role", needsCheck: true });
  if (recent[2]) Object.assign(recent[2], { company: "Unknown company", needsCheck: true, source: "Glassdoor" });

  const pathways: Prisma.PrPathwayCreateManyInput[] = STARTER_PATHWAYS.slice(0, 3).map((p, i) => ({
    ownerId, name: p.name, summary: p.summary, link: p.link,
    status: i === 0 ? "Preparing" : "Researching",
    steps: p.steps.map((s, j) => (i === 0 && j < 1 ? `[x] ${s}` : s)).join("\n"),
  }));

  // Streaks: a few weeks of ticks with gaps, so each streak shows a different length.
  const habits: Prisma.HabitCreateManyInput[] = DEFAULT_HABITS.map((h, i) => ({ id: `${ownerId}_h${i}`, ownerId, name: h.name, kind: h.kind, restWeekends: !!h.restWeekends, position: i }));
  const pattern: Record<string, (n: number) => boolean> = {
    Coding: (n) => n < 12 || (n > 13 && n % 3 !== 0),
    "Learning Java": (n) => n > 0 && n < 5,
    "DSA practice": (n) => n % 2 === 0,
    French: (n) => n < 23 && n !== 9,
    "Opened DayBrief": (n) => n < 30,
  };
  const habitLogs: Prisma.HabitLogCreateManyInput[] = habits.flatMap((h) =>
    pattern[h.name] ? Array.from({ length: 30 }, (_, n) => n).filter(pattern[h.name]).map((n) => ({ habitId: h.id!, ownerId, day: addDays(today, -n) })) : []
  );

  // Topics tagged with a streak; some already struck through on earlier days.
  const hid = (name: string) => habits.find((h) => h.name === name)!.id!;
  const topicList: [string, string, number | null][] = [
    ["DSA practice", "Two pointers: Valid Palindrome", 4], ["DSA practice", "Sliding window: Longest Substring Without Repeating", 2],
    ["DSA practice", "Binary search on answers", null], ["DSA practice", "Linked lists: Reverse a list", null], ["DSA practice", "Trees: BFS level order", null],
    ["Learning Java", "Records and sealed classes", 3], ["Learning Java", "Streams: map, filter, collect", null], ["Learning Java", "Generics and wildcards", null],
    ["French", "Passé composé vs imparfait", 1], ["French", "Les pronoms y et en", null], ["French", "Vocabulary: at work", null],
    ["Coding", "Add tests to the Budget tracker", null], ["Coding", "Deploy a Next.js app with a database", 5],
  ];
  const topics: Prisma.TopicCreateManyInput[] = topicList.map(([habit, title, ago], i) => ({
    ownerId, habitId: hid(habit), title, doneOn: ago === null ? null : addDays(today, -ago), createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
  }));

  const resources: Prisma.ResourceCreateManyInput[] = [
    ...STARTER_RESOURCES.map((r) => ({ ...r, ownerId })),
  ];

  const prompts: Prisma.PromptCreateManyInput[] = [
    { ownerId, title: "Tailor my resume to a job post", category: "Job search", body: "Here is my resume and a job posting. Rewrite my bullet points so they match the posting's keywords and duties, without inventing experience. Keep each bullet under 25 words and start with a strong verb.\n\nResume:\n[paste]\n\nJob posting:\n[paste]" },
    { ownerId, title: "Cover letter in my voice", category: "Job search", body: "Write a short cover letter (under 250 words) for this role. Friendly and direct, no clichés like \"I am writing to express my interest\". Mention one project that fits the role.\n\nRole:\n[paste]" },
    { ownerId, title: "French conversation partner", category: "French", body: "Be my French conversation partner at a B1 level. Ask me one question at a time about my day. After each answer, correct my mistakes in a short list, then ask the next question." },
    { ownerId, title: "Explain a LeetCode solution", category: "DSA", body: "Explain this solution step by step like I'm preparing for an interview: the idea, why it works, time and space complexity, and one common mistake.\n\nProblem:\n[paste]\n\nSolution:\n[paste]" },
    { ownerId, title: "Java concept with an example", category: "Java", body: "Teach me this Java concept in under 300 words with one small runnable example and one practice exercise: [concept]" },
  ];

  return {
    habits,
    habitLogs,
    topics,
    resources,
    prompts,
    tasks,
    apps,
    pathways,
    roles: [
      { ownerId, title: "Software developers and programmers", noc: "21232", teer: "1", notes: "Main target. Counts toward CEC." },
      { ownerId, title: "Web developers and programmers", noc: "21234", teer: "1", notes: "Frontend roles usually map here." },
      { ownerId, title: "Information systems specialists", noc: "21222", teer: "1", notes: "Business and systems analyst roles." },
    ] satisfies Prisma.PrRoleCreateManyInput[],
    keyDates: [
      { ownerId, label: "PGWP expiry", date: addDays(today, 214) },
      { ownerId, label: "Language test results expire", date: addDays(today, 430) },
      { ownerId, label: "Passport expiry", date: addDays(today, 980) },
    ] satisfies Prisma.KeyDateCreateManyInput[],
    work: [
      { ownerId, employer: "Calgary Tech Co.", role: "Junior Developer", teer: "1", start: addDays(today, -260), hoursPerWeek: 37.5 },
      { ownerId, employer: "Northwind (contract)", role: "Frontend Contractor", teer: "1", start: addDays(today, -120), hoursPerWeek: 10, selfEmployed: true },
      { ownerId, employer: "Campus bookstore", role: "Sales Associate", teer: "5", start: addDays(today, -900), end: addDays(today, -600), hoursPerWeek: 20, student: true },
    ] satisfies Prisma.WorkPeriodCreateManyInput[],
  };
}
