"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, setSetting } from "./db";
import { addDays, addMonths, currentPeriod, dow, todayStr } from "./time";
import { STARTER_PATHWAYS } from "./starters";
import { groqChat, groqEnabled } from "./groq";
import { advanceRepeating, type Repeat } from "./tasks";
import { requireViewer, type Viewer } from "./viewer";
import { DEMO_ROW_LIMIT } from "./demo-session";
import * as V from "./validation";
import { syncStep, type SyncResult } from "./job-sync";

export type ActionResult = { ok: boolean; message: string };
const ok = (message: string): ActionResult => ({ ok: true, message });
const fail = (message: string): ActionResult => ({ ok: false, message });
const refresh = () => revalidatePath("/", "layout");

function parse<T extends z.ZodType>(schema: T, f: FormData): z.infer<T> | string {
  const r = schema.safeParse(V.formObject(f));
  if (r.success) return r.data;
  const issue = r.error.issues[0];
  return `${issue.path.join(".") || "Input"}: ${issue.message}`;
}

async function roomFor(v: Viewer, count: () => Promise<number>) {
  if (v.demo && (await count()) >= DEMO_ROW_LIMIT) throw new Error("The demo has a limit on how much it saves.");
}

/* ---------- Tasks ---------- */
export async function addTask(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.taskSchema, f);
  if (typeof d === "string") return fail(d);
  await roomFor(v, () => db.task.count({ where: { ownerId: v.ownerId } }));
  await db.task.create({ data: { ...d, ownerId: v.ownerId } });
  refresh();
  return ok("Task added");
}

export async function updateTask(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.taskSchema.extend(V.id.shape), f);
  if (typeof d === "string") return fail(d);
  const { id, ...data } = d;
  await db.task.updateMany({ where: { id, ownerId: v.ownerId }, data });
  refresh();
  return ok("Saved");
}

// Completing a repeating task moves it to its next due date instead of closing it.
export async function toggleTask(id: string): Promise<ActionResult> {
  const v = await requireViewer();
  const t = await db.task.findFirst({ where: { id, ownerId: v.ownerId } });
  if (!t) return fail("Task not found");
  const today = todayStr();
  if (!t.done && t.repeat !== "none") {
    const due = advanceRepeating(t.due, t.repeat as Repeat, today);
    await db.task.update({ where: { id }, data: { due, lastDone: today } });
    refresh();
    return ok(`Done. Next one is due ${due}`);
  }
  await db.task.update({ where: { id }, data: { done: !t.done, doneAt: t.done ? null : new Date(), lastDone: t.done ? null : today } });
  refresh();
  return ok(t.done ? "Reopened" : "Done");
}

export async function deleteTask(id: string): Promise<ActionResult> {
  const v = await requireViewer();
  await db.task.deleteMany({ where: { id, ownerId: v.ownerId } });
  refresh();
  return ok("Deleted");
}

export async function addStarterReminders(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.starterReminders, f);
  if (typeof d === "string") return fail(d);
  const today = todayStr();
  const friday = addDays(today, (5 - dow(today) + 7) % 7);
  const [y, m, day] = today.split("-").map(Number);
  let invoiceDue = `${y}-${String(m).padStart(2, "0")}-${String(d.invoiceDay).padStart(2, "0")}`;
  if (d.invoiceDay < day) invoiceDue = addMonths(invoiceDue, 1);
  const projects = d.projects.split(",").map((p) => p.trim()).filter(Boolean).slice(0, 10);
  await db.task.createMany({
    data: [
      { ownerId: v.ownerId, title: "Submit weekly timesheet on QuickBooks", category: "Timesheet", due: friday, repeat: "weekly" },
      ...(projects.length ? projects : ["my project"]).map((p) => ({ ownerId: v.ownerId, title: `Send invoice: ${p}`, category: "Invoice", due: invoiceDue, repeat: "monthly" })),
    ],
  });
  refresh();
  return ok("Reminders added");
}

/* ---------- Job applications ---------- */
export async function addApplication(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.applicationSchema, f);
  if (typeof d === "string") return fail(d);
  await roomFor(v, () => db.jobApplication.count({ where: { ownerId: v.ownerId } }));
  try {
    await db.jobApplication.create({ data: { ...d, ownerId: v.ownerId } });
  } catch {
    return fail("That application is already logged.");
  }
  refresh();
  return ok(`Logged ${d.role} at ${d.company}`);
}

export async function setAppStatus(id: string, status: string): Promise<ActionResult> {
  const v = await requireViewer();
  const d = V.statusSchema.safeParse({ id, status });
  if (!d.success) return fail("Unknown status");
  // A status you set yourself wins: the Gmail sync won't change it afterwards.
  await db.jobApplication.updateMany({ where: { id, ownerId: v.ownerId }, data: { status: d.data.status, statusLocked: true, statusOn: todayStr() } });
  refresh();
  return ok(`Marked ${status}`);
}

export async function updateApplication(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.appEditSchema, f);
  if (typeof d === "string") return fail(d);
  await db.jobApplication.updateMany({ where: { id: d.id, ownerId: v.ownerId }, data: { company: d.company, role: d.role, source: d.source, needsCheck: false } });
  refresh();
  return ok(`Saved ${d.role} at ${d.company}`);
}

/** Read new job emails from Gmail. The browser calls this repeatedly until it reports done. */
export async function syncJobs(force = false): Promise<SyncResult> {
  const v = await requireViewer();
  if (v.demo) return { ok: true, done: true, remaining: 0, total: 0, added: 0, updated: 0, lastAt: Date.now() };
  const r = await syncStep(v.ownerId, force);
  if (r.ok && r.done && (r.added || r.updated)) refresh();
  return r;
}

export async function deleteApplication(id: string): Promise<ActionResult> {
  const v = await requireViewer();
  await db.jobApplication.deleteMany({ where: { id, ownerId: v.ownerId } });
  refresh();
  return ok("Deleted");
}

export async function setWeeklyGoal(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.goalSchema, f);
  if (typeof d === "string") return fail(d);
  await setSetting(v.ownerId, "weeklyGoal", String(d.goal));
  refresh();
  return ok(`Weekly goal set to ${d.goal}`);
}

/* ---------- PR ---------- */
export async function addRole(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.roleSchema, f);
  if (typeof d === "string") return fail(d);
  await roomFor(v, () => db.prRole.count({ where: { ownerId: v.ownerId } }));
  await db.prRole.create({ data: { ...d, ownerId: v.ownerId } });
  refresh();
  return ok("Role added");
}

export async function deleteRole(id: string): Promise<ActionResult> {
  const v = await requireViewer();
  await db.prRole.deleteMany({ where: { id, ownerId: v.ownerId } });
  refresh();
  return ok("Removed");
}

export async function addPathway(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.pathwaySchema, f);
  if (typeof d === "string") return fail(d);
  await roomFor(v, () => db.prPathway.count({ where: { ownerId: v.ownerId } }));
  await db.prPathway.create({ data: { ...d, ownerId: v.ownerId } });
  refresh();
  return ok("Pathway added");
}

export async function updatePathway(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.pathwaySchema.pick({ status: true, summary: true, steps: true }).extend(V.id.shape), f);
  if (typeof d === "string") return fail(d);
  const { id, ...data } = d;
  await db.prPathway.updateMany({ where: { id, ownerId: v.ownerId }, data });
  refresh();
  return ok("Saved");
}

export async function toggleStep(id: string, index: number): Promise<ActionResult> {
  const v = await requireViewer();
  const p = await db.prPathway.findFirst({ where: { id, ownerId: v.ownerId } });
  if (!p) return fail("Pathway not found");
  const lines = (p.steps ?? "").split("\n");
  if (lines[index] === undefined) return fail("Step not found");
  lines[index] = lines[index].startsWith("[x] ") ? lines[index].slice(4) : `[x] ${lines[index]}`;
  await db.prPathway.update({ where: { id }, data: { steps: lines.join("\n") } });
  refresh();
  return ok("Updated");
}

export async function deletePathway(id: string): Promise<ActionResult> {
  const v = await requireViewer();
  await db.prPathway.deleteMany({ where: { id, ownerId: v.ownerId } });
  refresh();
  return ok("Deleted");
}

export async function addStarterPathways(): Promise<ActionResult> {
  const v = await requireViewer();
  const existing = new Set((await db.prPathway.findMany({ where: { ownerId: v.ownerId } })).map((p) => p.name));
  const fresh = STARTER_PATHWAYS.filter((p) => !existing.has(p.name));
  await db.prPathway.createMany({
    data: fresh.map((p) => ({ ownerId: v.ownerId, name: p.name, summary: p.summary, steps: p.steps.join("\n"), link: p.link })),
  });
  refresh();
  return ok(`Added ${fresh.length} pathways`);
}

export async function deleteNote(id: string): Promise<ActionResult> {
  const v = await requireViewer();
  await db.prNote.deleteMany({ where: { id, ownerId: v.ownerId } });
  refresh();
  return ok("Deleted");
}

function parseJson(text: string): unknown {
  const cleaned = text.replace(/^\s*```(?:json)?/i, "").replace(/```\s*$/, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    return null;
  }
}

export async function importPr(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const text = String(f.get("text") ?? "").trim().slice(0, 50_000);
  if (!text) return fail("Paste something first.");
  let raw = parseJson(text);
  if (!raw && groqEnabled() && !v.demo) {
    try {
      raw = parseJson(
        await groqChat(
          "Convert the user's notes about Canadian permanent residence into JSON with keys roles[{title,noc,teer,notes}], pathways[{name,status,summary,steps[],link}], keyDates[{label,date YYYY-MM-DD}], notes[{title,body}]. Only include facts present in the notes. Return JSON only.",
          text,
          true
        )
      );
    } catch {
      raw = null;
    }
  }
  const parsed = raw ? V.prExportSchema.safeParse(raw) : null;
  if (!parsed?.success) {
    await db.prNote.create({ data: { ownerId: v.ownerId, title: `Imported notes, ${todayStr()}`, body: text } });
    refresh();
    return ok("Saved as a note (it wasn't in the JSON format).");
  }
  const d = parsed.data;
  const ownerId = v.ownerId;
  await db.$transaction([
    db.prRole.createMany({ data: d.roles.map((r) => ({ ownerId, title: r.title, noc: r.noc || null, teer: r.teer || null, notes: r.notes || null })) }),
    db.prPathway.createMany({
      data: d.pathways.map((p) => ({
        ownerId, name: p.name,
        status: (V.PATH_STATUS as readonly string[]).includes(p.status ?? "") ? p.status! : "Researching",
        summary: p.summary || null,
        steps: Array.isArray(p.steps) ? p.steps.join("\n") : p.steps || null,
        link: p.link?.startsWith("https://") ? p.link : null,
      })),
    }),
    db.keyDate.createMany({ data: d.keyDates.map((k) => ({ ownerId, label: k.label, date: k.date })) }),
    db.prNote.createMany({ data: d.notes.map((x) => ({ ownerId, title: x.title || "Note", body: x.body })) }),
  ]);
  const n = d.roles.length + d.pathways.length + d.keyDates.length + d.notes.length;
  refresh();
  return ok(`Imported ${n} item${n === 1 ? "" : "s"}.`);
}

/* ---------- Tracking ---------- */
export async function addKeyDate(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.keyDateSchema, f);
  if (typeof d === "string") return fail(d);
  await roomFor(v, () => db.keyDate.count({ where: { ownerId: v.ownerId } }));
  await db.keyDate.create({ data: { ...d, ownerId: v.ownerId } });
  refresh();
  return ok("Date added");
}

export async function deleteKeyDate(id: string): Promise<ActionResult> {
  const v = await requireViewer();
  await db.keyDate.deleteMany({ where: { id, ownerId: v.ownerId } });
  refresh();
  return ok("Deleted");
}

export async function addWork(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.workSchema, f);
  if (typeof d === "string") return fail(d);
  if (d.end && d.end < d.start) return fail("End date is before the start date.");
  await roomFor(v, () => db.workPeriod.count({ where: { ownerId: v.ownerId } }));
  await db.workPeriod.create({ data: { ...d, ownerId: v.ownerId } });
  refresh();
  return ok("Work period added");
}

export async function deleteWork(id: string): Promise<ActionResult> {
  const v = await requireViewer();
  await db.workPeriod.deleteMany({ where: { id, ownerId: v.ownerId } });
  refresh();
  return ok("Deleted");
}

/* ---------- Brief summary (Groq) ---------- */
export async function writeSummary(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const period = z.enum(["morning", "afternoon", "evening"]).catch(currentPeriod()).parse(f.get("period"));
  const key = `summary:${todayStr()}:${period}`;
  if (v.demo) return fail("The demo builds its brief from a template.");
  if (!groqEnabled()) return fail("Add GROQ_API_KEY to turn on AI briefs.");
  const payload = String(f.get("payload") ?? "").slice(0, 12_000);
  try {
    const text = await groqChat(
      `You write a short ${period} brief for one person's personal dashboard. Be warm but brief: at most 120 words. Start with the single most important thing. Then use "- " bullets for: what needs a reply, what's on the calendar (call out interviews), what's due (invoices, timesheets), and job-search progress. ${
        period === "evening" ? "Close with what's first tomorrow." : ""
      } Use only the facts given. Plain text, no markdown headings.`,
      payload
    );
    await setSetting(v.ownerId, key, text.trim());
    refresh();
    return ok("Brief written");
  } catch (e) {
    return fail(`Couldn't write the brief: ${(e as Error).message}`);
  }
}
