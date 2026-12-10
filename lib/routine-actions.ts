"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, getSetting, setSetting } from "./db";
import { requireViewer } from "./viewer";
import { todayStr } from "./time";
import { PROFILE_KEY, parseProfile, profileSchema } from "./routines/profile";
import { KINDS, parseDays, type Kind } from "./routines/schedule";
import { runRoutine } from "./routines/run";
import { setBackgroundAccess } from "./token-store";
import type { ActionResult } from "./actions";

const ok = (message: string): ActionResult => ({ ok: true, message });
const fail = (message: string): ActionResult => ({ ok: false, message });
const refresh = () => revalidatePath("/", "layout");

/* ---------- Leads ---------- */
const LEAD_STATUS = ["new", "saved", "dismissed"] as const;

export async function setLeadStatus(id: string, status: string): Promise<ActionResult> {
  const v = await requireViewer();
  const s = z.enum(LEAD_STATUS).safeParse(status);
  if (!s.success) return fail("Unknown status");
  await db.jobLead.updateMany({ where: { id, ownerId: v.ownerId }, data: { status: s.data } });
  refresh();
  return ok(s.data === "saved" ? "Saved" : s.data === "dismissed" ? "Dismissed" : "Moved back to new");
}

/** You applied: the lead becomes an application in Jobs. */
export async function markLeadApplied(id: string): Promise<ActionResult> {
  const v = await requireViewer();
  const l = await db.jobLead.findFirst({ where: { id, ownerId: v.ownerId } });
  if (!l) return fail("Lead not found");
  await db.jobApplication.create({
    data: {
      ownerId: v.ownerId, company: l.company, role: l.title, appliedOn: todayStr(), source: "Other",
      prEligible: !!l.teer && Number(l.teer) <= 3, noc: l.noc, link: l.url.slice(0, 500),
      notes: `From DayBrief leads (${l.groupName}).`,
    },
  });
  await db.jobLead.update({ where: { id }, data: { status: "applied" } });
  refresh();
  return ok(`Logged ${l.title} at ${l.company}`);
}

/* ---------- Routines ---------- */
const kindSchema = z.enum(KINDS);

export async function runRoutineNow(kind: string): Promise<ActionResult> {
  const v = await requireViewer();
  const k = kindSchema.safeParse(kind);
  if (!k.success) return fail("Unknown routine");
  if (v.demo) return fail("Routines don't run in the demo. The results shown are examples.");
  const r = await runRoutine(v.ownerId, k.data as Kind, "manual");
  refresh();
  return r.ok ? ok(r.summary) : fail(r.summary);
}

const scheduleSchema = z.object({
  kind: kindSchema,
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Pick a time"),
  enabled: z.boolean(),
  days: z.array(z.coerce.number().int().min(0).max(6)).min(1, "Pick at least one day"),
});

export async function saveSchedule(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const r = scheduleSchema.safeParse({ kind: f.get("kind"), time: f.get("time"), enabled: f.get("enabled") === "on", days: f.getAll("days") });
  if (!r.success) return fail(r.error.issues[0].message);
  const days = parseDays(r.data.days.join(",")).join(",");
  await db.routine.updateMany({ where: { ownerId: v.ownerId, kind: r.data.kind }, data: { time: r.data.time, days, enabled: r.data.enabled } });
  refresh();
  return ok("Schedule saved");
}

export async function setRoutineEnabled(kind: string, enabled: boolean): Promise<ActionResult> {
  const v = await requireViewer();
  const k = kindSchema.safeParse(kind);
  if (!k.success) return fail("Unknown routine");
  await db.routine.updateMany({ where: { ownerId: v.ownerId, kind: k.data }, data: { enabled } });
  refresh();
  return ok(enabled ? "Turned on" : "Turned off");
}

const num = (f: FormData, k: string) => Number(String(f.get(k) ?? "").replace(/[$,\s]/g, ""));

export async function saveProfile(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const current = parseProfile(await getSetting(v.ownerId, PROFILE_KEY, ""));
  const groups: { name: string; tier: number; titles: string[] }[] = [];
  for (let i = 0; i < 16; i++) {
    if (!f.has(`g${i}_titles`)) continue;
    const titles = String(f.get(`g${i}_titles`)).split(/\n|,/).map((t) => t.trim()).filter(Boolean);
    const name = String(f.get(`g${i}_name`) ?? "").trim();
    if (titles.length) groups.push({ name: name || titles[0], tier: Number(f.get(`g${i}_tier`)) || 3, titles });
  }
  const r = profileSchema.safeParse({
    city: String(f.get("city") ?? ""),
    province: String(f.get("province") ?? ""),
    remoteCanada: f.get("remoteCanada") === "on",
    minSalary: num(f, "minSalary"),
    preferredSalary: num(f, "preferredSalary"),
    maxDays: num(f, "maxDays"),
    allowTemporary: f.get("allowTemporary") === "on",
    excludeContractors: f.get("excludeContractors") === "on",
    skills: String(f.get("skills") ?? ""),
    groups: groups.length ? groups : current.groups,
  });
  if (!r.success) {
    const i = r.error.issues[0];
    return fail(`${i.path.join(" ") || "Profile"}: ${i.message}`);
  }
  if (!r.data.city && !r.data.province && !r.data.remoteCanada) return fail("Add a city or province, or turn on remote in Canada.");
  const goal = num(f, "weeklyGoal");
  if (goal) {
    if (!Number.isInteger(goal) || goal < 1 || goal > 200) return fail("Weekly goal: pick a number from 1 to 200");
    await setSetting(v.ownerId, "weeklyGoal", String(goal));
  }
  await setSetting(v.ownerId, PROFILE_KEY, JSON.stringify(r.data));
  refresh();
  return ok("Search profile saved");
}

export async function setBackgroundAccessAction(on: boolean): Promise<ActionResult> {
  const v = await requireViewer();
  if (v.demo) return fail("Not available in the demo.");
  await setBackgroundAccess(v.ownerId, on);
  refresh();
  return ok(on ? "Turned on. Sign out and sign in again to save Google access." : "Google access removed. Routines that need Gmail will pause.");
}

/** Turn an item from a weekly review or check-in into a task. */
export async function addTaskFromRun(runId: string, key: string): Promise<ActionResult> {
  const v = await requireViewer();
  const run = await db.routineRun.findFirst({ where: { id: runId, ownerId: v.ownerId } });
  if (!run?.data) return fail("That review is gone");
  const data = JSON.parse(run.data) as { waiting?: { key: string; title: string; category?: string }[]; followUps?: { key: string; title: string }[] };
  const item = [...(data.waiting ?? []), ...(data.followUps ?? [])].find((i) => i.key === key);
  if (!item) return fail("Item not found");
  const exists = await db.task.findFirst({ where: { ownerId: v.ownerId, title: item.title, done: false } });
  if (exists) return ok("Already in your tasks");
  const category = "category" in item && typeof item.category === "string" ? item.category : "Job search";
  await db.task.create({ data: { ownerId: v.ownerId, title: item.title, category, due: todayStr() } });
  refresh();
  return ok("Task added");
}
