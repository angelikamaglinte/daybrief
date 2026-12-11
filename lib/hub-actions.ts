"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "./db";
import { todayStr } from "./time";
import { requireViewer, type Viewer } from "./viewer";
import { DEMO_ROW_LIMIT } from "./demo-session";
import { STARTER_RESOURCES } from "./resources";
import * as V from "./validation";
import type { ActionResult } from "./actions";

// Resources, Prompts and Streaks.
const ok = (message: string): ActionResult => ({ ok: true, message });
const fail = (message: string): ActionResult => ({ ok: false, message });
const refresh = () => revalidatePath("/", "layout");

function parse<T extends z.ZodType>(schema: T, f: FormData): z.infer<T> | string {
  const r = schema.safeParse(V.formObject(f));
  if (r.success) return r.data;
  const issue = r.error.issues[0];
  return issue.message === "Required" ? `${issue.path.join(".") || "Input"}: Required` : issue.message;
}

async function roomFor(v: Viewer, count: () => Promise<number>) {
  if (v.demo && (await count()) >= DEMO_ROW_LIMIT) throw new Error("The demo has a limit on how much it saves.");
}

/* ---------- Resources ---------- */
export async function addResource(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.resourceSchema, f);
  if (typeof d === "string") return fail(d);
  await roomFor(v, () => db.resource.count({ where: { ownerId: v.ownerId } }));
  await db.resource.create({ data: { ...d, ownerId: v.ownerId } });
  refresh();
  return ok(`Added ${d.title}`);
}

export async function updateResource(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.resourceSchema.extend(V.id.shape), f);
  if (typeof d === "string") return fail(d);
  const { id, ...data } = d;
  await db.resource.updateMany({ where: { id, ownerId: v.ownerId }, data });
  refresh();
  return ok("Saved");
}

export async function deleteResource(id: string): Promise<ActionResult> {
  const v = await requireViewer();
  await db.resource.deleteMany({ where: { id, ownerId: v.ownerId } });
  refresh();
  return ok("Deleted");
}

/** Adds the starter links you don't have yet (matched by link), so pressing it twice adds nothing. */
export async function addStarterResources(): Promise<ActionResult> {
  const v = await requireViewer();
  const have = new Set((await db.resource.findMany({ where: { ownerId: v.ownerId }, select: { url: true } })).map((r) => r.url));
  const add = STARTER_RESOURCES.filter((r) => !have.has(r.url));
  if (!add.length) return ok("You already have all the starter links");
  await db.resource.createMany({ data: add.map((r) => ({ ...r, ownerId: v.ownerId })) });
  refresh();
  return ok(`Added ${add.length} links`);
}

/* ---------- Prompts ---------- */
export async function addPrompt(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.promptSchema, f);
  if (typeof d === "string") return fail(d);
  await roomFor(v, () => db.prompt.count({ where: { ownerId: v.ownerId } }));
  await db.prompt.create({ data: { ...d, ownerId: v.ownerId } });
  refresh();
  return ok("Prompt saved");
}

export async function updatePrompt(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.promptSchema.extend(V.id.shape), f);
  if (typeof d === "string") return fail(d);
  const { id, ...data } = d;
  await db.prompt.updateMany({ where: { id, ownerId: v.ownerId }, data });
  refresh();
  return ok("Saved");
}

export async function deletePrompt(id: string): Promise<ActionResult> {
  const v = await requireViewer();
  await db.prompt.deleteMany({ where: { id, ownerId: v.ownerId } });
  refresh();
  return ok("Deleted");
}

/* ---------- Streaks ---------- */
/** Tick or untick a habit for today. Only habits you tick yourself; the others count on their own. */
export async function toggleHabitToday(id: string): Promise<ActionResult> {
  const v = await requireViewer();
  const h = await db.habit.findFirst({ where: { id, ownerId: v.ownerId } });
  if (!h) return fail("That streak no longer exists");
  if (h.kind !== "manual") return fail("This one counts on its own");
  const day = todayStr();
  const key = { habitId_day: { habitId: id, day } };
  const had = await db.habitLog.findUnique({ where: key });
  if (!had && (await db.topic.count({ where: { habitId: id, doneOn: day } }))) {
    return fail(`${h.name} is done today from a topic you struck through. Untick the topic to undo it.`);
  }
  if (had) await db.habitLog.delete({ where: key });
  else await db.habitLog.create({ data: { habitId: id, ownerId: v.ownerId, day } });
  refresh();
  return ok(had ? `${h.name}: unticked for today` : `${h.name}: done for today`);
}

export async function addHabit(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.habitSchema, f);
  if (typeof d === "string") return fail(d);
  const count = await db.habit.count({ where: { ownerId: v.ownerId } });
  if (count >= 20) return fail("You can keep up to 20 streaks");
  await db.habit.create({ data: { ownerId: v.ownerId, name: d.name, restWeekends: d.restWeekends, kind: "manual", position: count } });
  refresh();
  return ok(`Added ${d.name}`);
}

export async function deleteHabit(id: string): Promise<ActionResult> {
  const v = await requireViewer();
  await db.habit.deleteMany({ where: { id, ownerId: v.ownerId } });
  refresh();
  return ok("Streak removed");
}

export async function setHabitRestWeekends(id: string, restWeekends: boolean): Promise<ActionResult> {
  const v = await requireViewer();
  await db.habit.updateMany({ where: { id, ownerId: v.ownerId }, data: { restWeekends } });
  refresh();
  return ok(restWeekends ? "Weekends won't break this streak" : "Weekends count for this streak");
}

/* ---------- Topics ---------- */
export async function addTopics(_: unknown, f: FormData): Promise<ActionResult> {
  const v = await requireViewer();
  const d = parse(V.topicsSchema, f);
  if (typeof d === "string") return fail(d);
  const h = await db.habit.findFirst({ where: { id: d.habitId, ownerId: v.ownerId, kind: "manual" } });
  if (!h) return fail("Pick one of your streaks");
  const count = await db.topic.count({ where: { ownerId: v.ownerId } });
  if (count + d.titles.length > (v.demo ? DEMO_ROW_LIMIT : 2000)) return fail("That's more topics than DayBrief keeps. Delete some finished ones first.");
  await db.topic.createMany({ data: d.titles.map((title) => ({ ownerId: v.ownerId, habitId: h.id, title })) });
  refresh();
  return ok(d.titles.length === 1 ? `Added to ${h.name}` : `Added ${d.titles.length} topics to ${h.name}`);
}

/** Strike a topic through (counts its streak for today), or bring it back. */
export async function toggleTopic(id: string): Promise<ActionResult> {
  const v = await requireViewer();
  const t = await db.topic.findFirst({ where: { id, ownerId: v.ownerId }, include: { habit: { select: { name: true } } } });
  if (!t) return fail("That topic no longer exists");
  const today = todayStr();
  await db.topic.update({ where: { id }, data: { doneOn: t.doneOn ? null : today } });
  refresh();
  return ok(t.doneOn ? "Back on your list" : `Done. ${t.habit.name} counts for today`);
}

export async function deleteTopic(id: string): Promise<ActionResult> {
  const v = await requireViewer();
  await db.topic.deleteMany({ where: { id, ownerId: v.ownerId } });
  refresh();
  return ok("Topic deleted");
}
