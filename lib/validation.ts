import { z } from "zod";
import { REPEATS } from "./tasks";
import { SOURCES, STATUSES } from "./stats";

// Every form goes through one of these schemas before touching the database.
// Fields a form leaves out arrive as undefined: treat them as empty.
const text = (max: number) => z.string().trim().max(max).default("");
const required = (max: number) => z.string({ error: "Required" }).trim().min(1, "Required").max(max);
const optional = (max: number) => text(max).transform((v) => v || null);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");
const optionalDate = z.union([date, z.literal("")]).default("").transform((v) => v || null);
const httpsUrl = z.union([z.url().startsWith("https://"), z.literal("")]).default("").transform((v) => v || null);
const check = z.union([z.literal("on"), z.literal("")]).optional().transform((v) => v === "on");
const teer = z.enum(["0", "1", "2", "3", "4", "5"]);
export const CATEGORIES = ["Personal", "Work", "Invoice", "Timesheet", "Job search", "PR", "Health", "Money"] as const;
export const PATH_STATUS = ["Researching", "Eligible", "Preparing", "Submitted", "Not eligible"] as const;

export const id = z.object({ id: z.string().min(1).max(40) });

export const taskSchema = z.object({
  title: required(200),
  category: z.enum(CATEGORIES).catch("Personal"),
  due: optionalDate,
  repeat: z.enum(REPEATS).catch("none"),
  notes: optional(1000),
});

export const starterReminders = z.object({
  projects: text(500),
  invoiceDay: z.coerce.number().int().min(1).max(28).catch(1),
});

export const applicationSchema = z.object({
  company: required(120),
  role: required(160),
  appliedOn: date,
  source: z.enum(SOURCES).catch("Other"),
  status: z.enum(STATUSES).catch("Applied"),
  prEligible: check,
  noc: z.union([z.string().regex(/^\d{5}$/, "NOC codes have 5 digits"), z.literal("")]).default("").transform((v) => v || null),
  link: httpsUrl,
  notes: optional(1000),
  gmailId: optional(64),
});

export const appEditSchema = z.object({ id: z.string().min(1).max(40), company: required(120), role: required(160), source: z.enum(SOURCES).catch("Other") });
export const statusSchema = z.object({ id: z.string().min(1).max(40), status: z.enum(STATUSES) });
export const goalSchema = z.object({ goal: z.coerce.number().int().min(1).max(200) });

export const roleSchema = z.object({ title: required(160), noc: optional(10), teer: z.union([teer, z.literal("-"), z.literal("")]).default("").transform((v) => (v === "-" || !v ? null : v)), notes: optional(500) });

export const pathwaySchema = z.object({
  name: required(200),
  status: z.enum(PATH_STATUS).catch("Researching"),
  summary: optional(3000),
  steps: optional(5000),
  link: httpsUrl,
});

export const keyDateSchema = z.object({ label: required(120), date, notes: optional(300) });

export const workSchema = z.object({
  employer: required(120),
  role: text(120),
  teer: teer.catch("1"),
  start: date,
  end: optionalDate,
  hoursPerWeek: z.coerce.number().min(1).max(80).catch(40),
  selfEmployed: check,
  student: check,
});

// What a PR agent export may contain. Unknown fields are ignored.
export const prExportSchema = z.object({
  roles: z.array(z.object({ title: z.string().min(1).max(160), noc: z.coerce.string().max(10).optional(), teer: z.coerce.string().max(1).optional(), notes: z.string().max(500).optional() })).max(50).default([]),
  pathways: z.array(z.object({ name: z.string().min(1).max(200), status: z.string().max(40).optional(), summary: z.string().max(3000).optional(), steps: z.union([z.array(z.string().max(300)).max(40), z.string().max(5000)]).optional(), link: z.string().max(500).optional() })).max(30).default([]),
  keyDates: z.array(z.object({ label: z.string().min(1).max(120), date })).max(30).default([]),
  notes: z.array(z.object({ title: z.string().max(160).optional(), body: z.string().min(1).max(10000) })).max(30).default([]),
});

/** FormData → plain object of strings, for schema parsing. */
export function formObject(f: FormData) {
  const o: Record<string, string> = {};
  for (const [k, v] of f.entries()) if (typeof v === "string") o[k] = v;
  return o;
}

export const resourceSchema = z.object({
  category: required(60),
  title: required(120),
  url: z.url({ error: "Use a full link, like https://example.com" }).refine((u) => /^https?:\/\//.test(u), "Use a link that starts with https:// (or http://)").max(500),
  note: optional(200),
});

export const promptSchema = z.object({
  title: required(120),
  category: text(60).transform((v) => v || "General"),
  body: required(20000),
});

export const habitSchema = z.object({
  name: required(60),
  restWeekends: check,
});

/** One topic per line; blank lines and list markers ("-", "1.", "•") are dropped. */
export const topicsSchema = z.object({
  habitId: z.string().min(1, "Pick a streak").max(40),
  titles: required(10000).transform((v) =>
    [...new Set(v.split(/\r?\n/).map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)]|\[[ xX]?\])\s*/, "").trim()).filter(Boolean).map((l) => l.slice(0, 200)))]
  ).refine((l) => l.length > 0, "Add at least one topic").refine((l) => l.length <= 200, "Up to 200 topics at a time"),
});
