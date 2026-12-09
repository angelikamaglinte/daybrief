"use server";

import { revalidatePath } from "next/cache";
import { db, setSetting } from "./db";
import { addDays, addMonths, dow, todayStr } from "./time";
import { STARTER_PATHWAYS } from "./starters";
import { groqChat, groqEnabled } from "./groq";
import { auth } from "@/auth";

async function guard() {
  const s = await auth();
  if (!s) throw new Error("Not signed in");
}
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const opt = (f: FormData, k: string) => str(f, k) || null;
const refresh = () => revalidatePath("/", "layout");

/* ---------- Tasks ---------- */
export async function addTask(f: FormData) {
  await guard();
  const title = str(f, "title");
  if (!title) return;
  await db.task.create({
    data: { title, category: str(f, "category") || "Personal", due: opt(f, "due"), repeat: str(f, "repeat") || "none", notes: opt(f, "notes") },
  });
  refresh();
}

export async function updateTask(f: FormData) {
  await guard();
  await db.task.update({
    where: { id: str(f, "id") },
    data: { title: str(f, "title"), category: str(f, "category"), due: opt(f, "due"), repeat: str(f, "repeat") || "none", notes: opt(f, "notes") },
  });
  refresh();
}

function nextDue(due: string, repeat: string) {
  if (repeat === "weekly") return addDays(due, 7);
  if (repeat === "biweekly") return addDays(due, 14);
  if (repeat === "monthly") return addMonths(due, 1);
  return due;
}

// Completing a repeating task moves it to its next due date instead of closing it.
export async function toggleTask(f: FormData) {
  await guard();
  const t = await db.task.findUnique({ where: { id: str(f, "id") } });
  if (!t) return;
  if (!t.done && t.repeat !== "none") {
    let due = nextDue(t.due ?? todayStr(), t.repeat);
    while (due <= todayStr()) due = nextDue(due, t.repeat);
    await db.task.update({ where: { id: t.id }, data: { due, lastDone: todayStr() } });
  } else {
    await db.task.update({ where: { id: t.id }, data: { done: !t.done, doneAt: t.done ? null : new Date(), lastDone: t.done ? null : todayStr() } });
  }
  refresh();
}

export async function deleteTask(f: FormData) {
  await guard();
  await db.task.delete({ where: { id: str(f, "id") } });
  refresh();
}

export async function addStarterReminders(f: FormData) {
  await guard();
  const today = todayStr();
  const friday = addDays(today, (5 - dow(today) + 7) % 7);
  const projects = str(f, "projects").split(",").map((p) => p.trim()).filter(Boolean);
  const invoiceDay = Number(str(f, "invoiceDay")) || 1;
  const [y, m, d] = today.split("-").map(Number);
  let invoiceDue = `${y}-${String(m).padStart(2, "0")}-${String(Math.min(invoiceDay, 28)).padStart(2, "0")}`;
  if (invoiceDay < d) invoiceDue = addMonths(invoiceDue, 1);
  await db.task.create({ data: { title: "Submit weekly timesheet on QuickBooks", category: "Timesheet", due: friday, repeat: "weekly" } });
  for (const p of projects.length ? projects : ["my project"]) {
    await db.task.create({ data: { title: `Send invoice: ${p}`, category: "Invoice", due: invoiceDue, repeat: "monthly" } });
  }
  refresh();
}

/* ---------- Job applications ---------- */
export async function addApplication(f: FormData) {
  await guard();
  const company = str(f, "company");
  const role = str(f, "role");
  if (!company || !role) return;
  const link = str(f, "link");
  await db.jobApplication.create({
    data: {
      company, role,
      appliedOn: str(f, "appliedOn") || todayStr(),
      source: str(f, "source") || "LinkedIn",
      status: str(f, "status") || "Applied",
      prEligible: f.get("prEligible") === "on",
      noc: opt(f, "noc"),
      link: link.startsWith("https://") ? link : null,
      notes: opt(f, "notes"),
      gmailId: opt(f, "gmailId"),
    },
  });
  refresh();
}

export async function setAppStatus(id: string, status: string) {
  await guard();
  await db.jobApplication.update({ where: { id }, data: { status } });
  refresh();
}

export async function deleteApplication(f: FormData) {
  await guard();
  await db.jobApplication.delete({ where: { id: str(f, "id") } });
  refresh();
}

export async function dismissGmailSuggestion(f: FormData) {
  await guard();
  const id = str(f, "gmailId");
  const cur = await db.setting.findUnique({ where: { key: "dismissedGmail" } });
  const list = new Set((cur?.value ?? "").split(",").filter(Boolean));
  list.add(id);
  await setSetting("dismissedGmail", [...list].slice(-300).join(","));
  refresh();
}

export async function setWeeklyGoal(f: FormData) {
  await guard();
  const n = Math.max(1, Math.min(200, Number(str(f, "goal")) || 10));
  await setSetting("weeklyGoal", String(n));
  refresh();
}

/* ---------- PR ---------- */
export async function addRole(f: FormData) {
  await guard();
  const title = str(f, "title");
  if (!title) return;
  await db.prRole.create({ data: { title, noc: opt(f, "noc"), teer: opt(f, "teer"), notes: opt(f, "notes") } });
  refresh();
}
export async function deleteRole(f: FormData) {
  await guard();
  await db.prRole.delete({ where: { id: str(f, "id") } });
  refresh();
}
export async function addPathway(f: FormData) {
  await guard();
  const name = str(f, "name");
  if (!name) return;
  await db.prPathway.create({ data: { name, summary: opt(f, "summary"), steps: opt(f, "steps"), link: opt(f, "link"), status: str(f, "status") || "Researching" } });
  refresh();
}
export async function updatePathway(f: FormData) {
  await guard();
  await db.prPathway.update({ where: { id: str(f, "id") }, data: { status: str(f, "status"), summary: opt(f, "summary"), steps: opt(f, "steps") } });
  refresh();
}
export async function toggleStep(f: FormData) {
  await guard();
  const p = await db.prPathway.findUnique({ where: { id: str(f, "id") } });
  if (!p) return;
  const i = Number(str(f, "i"));
  const lines = (p.steps ?? "").split("\n");
  if (lines[i] !== undefined) {
    lines[i] = lines[i].startsWith("[x] ") ? lines[i].slice(4) : `[x] ${lines[i]}`;
    await db.prPathway.update({ where: { id: p.id }, data: { steps: lines.join("\n") } });
  }
  refresh();
}
export async function deletePathway(f: FormData) {
  await guard();
  await db.prPathway.delete({ where: { id: str(f, "id") } });
  refresh();
}
export async function addStarterPathways() {
  await guard();
  const existing = new Set((await db.prPathway.findMany()).map((p) => p.name));
  for (const p of STARTER_PATHWAYS) {
    if (existing.has(p.name)) continue;
    await db.prPathway.create({ data: { name: p.name, summary: p.summary, steps: p.steps.join("\n"), link: p.link } });
  }
  refresh();
}
export async function deleteNote(f: FormData) {
  await guard();
  await db.prNote.delete({ where: { id: str(f, "id") } });
  refresh();
}

type Export = {
  roles?: { title?: string; noc?: string; teer?: string | number; notes?: string }[];
  pathways?: { name?: string; status?: string; summary?: string; steps?: string[] | string; link?: string }[];
  keyDates?: { label?: string; date?: string }[];
  notes?: { title?: string; body?: string }[];
};

function parseJson(text: string): Export | null {
  const cleaned = text.replace(/^```(?:json)?/i, "").replace(/```\s*$/, "").trim();
  try {
    const v = JSON.parse(cleaned);
    return v && typeof v === "object" ? v : null;
  } catch {
    return null;
  }
}

export async function importPr(_: unknown, f: FormData): Promise<string> {
  await guard();
  const text = str(f, "text");
  if (!text) return "Paste something first.";
  let data = parseJson(text);
  if (!data && groqEnabled()) {
    try {
      const out = await groqChat(
        "Convert the user's notes about Canadian permanent residence into JSON with keys roles[{title,noc,teer,notes}], pathways[{name,status,summary,steps[],link}], keyDates[{label,date YYYY-MM-DD}], notes[{title,body}]. Only include facts present in the notes. Return JSON only.",
        text, true
      );
      data = parseJson(out);
    } catch {
      data = null;
    }
  }
  if (!data) {
    await db.prNote.create({ data: { title: `Imported notes, ${todayStr()}`, body: text } });
    refresh();
    return "Saved as a note (it wasn't in the JSON format).";
  }
  let n = 0;
  for (const r of data.roles ?? []) if (r.title) { await db.prRole.create({ data: { title: r.title, noc: r.noc || null, teer: r.teer != null ? String(r.teer) : null, notes: r.notes || null } }); n++; }
  for (const p of data.pathways ?? []) if (p.name) {
    const steps = Array.isArray(p.steps) ? p.steps.join("\n") : p.steps || null;
    const link = p.link?.startsWith("https://") ? p.link : null;
    await db.prPathway.create({ data: { name: p.name, status: p.status || "Researching", summary: p.summary || null, steps, link } }); n++;
  }
  for (const k of data.keyDates ?? []) if (k.label && /^\d{4}-\d{2}-\d{2}$/.test(k.date ?? "")) { await db.keyDate.create({ data: { label: k.label, date: k.date! } }); n++; }
  for (const x of data.notes ?? []) if (x.body) { await db.prNote.create({ data: { title: x.title || "Note", body: x.body } }); n++; }
  refresh();
  return `Imported ${n} item${n === 1 ? "" : "s"}.`;
}

/* ---------- Tracking ---------- */
export async function addKeyDate(f: FormData) {
  await guard();
  const label = str(f, "label");
  const date = str(f, "date");
  if (!label || !date) return;
  await db.keyDate.create({ data: { label, date, notes: opt(f, "notes") } });
  refresh();
}
export async function deleteKeyDate(f: FormData) {
  await guard();
  await db.keyDate.delete({ where: { id: str(f, "id") } });
  refresh();
}
export async function addWork(f: FormData) {
  await guard();
  const employer = str(f, "employer");
  const start = str(f, "start");
  if (!employer || !start) return;
  await db.workPeriod.create({
    data: {
      employer, role: str(f, "role"), teer: str(f, "teer") || "1", start, end: opt(f, "end"),
      hoursPerWeek: Number(str(f, "hoursPerWeek")) || 40,
      selfEmployed: f.get("selfEmployed") === "on", student: f.get("student") === "on",
    },
  });
  refresh();
}
export async function deleteWork(f: FormData) {
  await guard();
  await db.workPeriod.delete({ where: { id: str(f, "id") } });
  refresh();
}

/* ---------- Brief summary (Groq) ---------- */
export async function writeSummary(f: FormData) {
  await guard();
  if (!groqEnabled()) return;
  const period = str(f, "period");
  const payload = str(f, "payload");
  try {
    const text = await groqChat(
      `You write a short ${period} brief for one person's personal dashboard. Be warm but brief: at most 120 words. Start with the single most important thing. Then use "- " bullets for: what needs a reply, what's on the calendar (call out interviews), what's due (invoices, timesheets), and job-search progress. ${
        period === "evening" ? "Close with what's first tomorrow." : ""
      } Use only the facts given. Plain text, no markdown headings.`,
      payload
    );
    await setSetting(`summary:${todayStr()}:${period}`, text.trim());
  } catch (e) {
    await setSetting(`summary:${todayStr()}:${period}`, `Couldn't write the summary: ${(e as Error).message}`);
  }
  refresh();
}
