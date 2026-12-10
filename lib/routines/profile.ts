import { z } from "zod";

// What the daily job search looks for. Starts from the criteria you had in ChatGPT;
// edit it on the Routines page.

export type RoleGroup = { name: string; tier: 1 | 2 | 3; titles: string[] };

export const DEFAULT_GROUPS: RoleGroup[] = [
  { name: "Software development", tier: 1, titles: ["Software Developer", "Software Engineer", "Full-Stack Developer", "Full-Stack Engineer", "Frontend Developer", "Frontend Engineer", "Backend Developer", "Backend Engineer", "Java Developer", "Java Engineer", "Application Developer", "ServiceNow Developer", ".NET Developer", "Web Developer", "Integration Developer", "Integration Engineer"] },
  { name: "AI & machine learning", tier: 1, titles: ["AI/ML Software Engineer", "AI Engineer", "Applied AI Engineer", "AI/ML Developer", "Generative AI Engineer", "Generative AI Developer", "LLM Engineer", "AI Agent Developer", "Agentic AI Engineer", "AI Full-Stack Developer", "AI Solutions Engineer", "AI Automation Engineer", "AI Integration Engineer", "Machine Learning Engineer", "MLOps Engineer", "Computer Vision Engineer", "Forward Deployed Engineer"] },
  { name: "IT & business systems analysis", tier: 1, titles: ["IT Analyst", "Business Systems Analyst", "IT Business Analyst", "Application Analyst", "Systems Analyst", "Technical Business Analyst", "Functional Analyst", "Business Systems Specialist", "Information Systems Specialist"] },
  { name: "Application support & service desk", tier: 2, titles: ["Application Support Analyst", "Technical Support Analyst", "IT Support Specialist", "Service Desk Analyst", "Production Support Analyst", "Application Support Engineer", "User Support Technician"] },
  { name: "QA & testing", tier: 2, titles: ["QA Analyst", "QA Engineer", "Software Tester", "Software QA Engineer", "Test Automation Engineer", "Software Development Engineer in Test", "SDET", "Information Systems Testing Technician"] },
  { name: "Data, BI & reporting", tier: 2, titles: ["Data Analyst", "Database Analyst", "Business Intelligence Analyst", "Reporting Analyst", "BI Developer", "SQL Developer", "Data Engineer"] },
  { name: "IT project coordination", tier: 3, titles: ["IT Project Coordinator", "Technical Project Coordinator", "Project Analyst", "IT Project Analyst", "PMO Analyst"] },
  { name: "Business operations", tier: 3, titles: ["Business Operations Analyst", "Business Operations Coordinator", "Business Management Consultant", "Operations Analyst", "Business Process Analyst"] },
  { name: "Office administration", tier: 3, titles: ["Executive Assistant", "Administrative Officer", "Administrative Assistant", "Office Administrator", "Office Coordinator"] },
];

export const profileSchema = z.object({
  city: z.string().trim().max(60).default("Calgary"),
  province: z.string().trim().max(60).default("Alberta"),
  remoteCanada: z.boolean().default(true),
  minSalary: z.number().int().min(0).max(1_000_000).default(60000),
  preferredSalary: z.number().int().min(0).max(1_000_000).default(90000),
  maxDays: z.number().int().min(1).max(30).default(5),
  allowTemporary: z.boolean().default(true), // full-time temporary or contract roles
  excludeContractors: z.boolean().default(true),
  skills: z.string().trim().max(600).default("JavaScript, TypeScript, React, Next.js, Node.js, PostgreSQL, Prisma, Tailwind CSS, REST APIs, Git, Vercel"),
  groups: z
    .array(z.object({ name: z.string().trim().min(1).max(60), tier: z.union([z.literal(1), z.literal(2), z.literal(3)]), titles: z.array(z.string().trim().min(2).max(80)).max(40) }))
    .max(15)
    .default(DEFAULT_GROUPS),
});

export type SearchProfile = z.infer<typeof profileSchema>;
export const PROFILE_KEY = "searchProfile";

export function parseProfile(json: string | null | undefined): SearchProfile {
  try {
    const r = profileSchema.safeParse(json ? JSON.parse(json) : {});
    if (r.success) return r.data;
  } catch {}
  return profileSchema.parse({});
}

export const skillList = (p: SearchProfile) =>
  p.skills.split(/[,\n]/).map((s) => s.trim()).filter((s) => s.length > 1);
