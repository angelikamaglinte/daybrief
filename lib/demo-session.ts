import "server-only";
import { randomBytes } from "node:crypto";
import { db, setSetting } from "./db";
import { demoSeed } from "./demo";
import { demoRoutines } from "./demo-routines";
import { todayStr } from "./time";

const DAY_MS = 24 * 3600_000;
const MAX_ACTIVE = 500;

async function deleteOwner(ownerId: string) {
  const where = { ownerId };
  await db.$transaction([
    db.task.deleteMany({ where }),
    db.jobApplication.deleteMany({ where }),
    db.prRole.deleteMany({ where }),
    db.prPathway.deleteMany({ where }),
    db.prNote.deleteMany({ where }),
    db.keyDate.deleteMany({ where }),
    db.workPeriod.deleteMany({ where }),
    db.setting.deleteMany({ where }),
    db.jobLead.deleteMany({ where }),
    db.routineRun.deleteMany({ where }),
    db.routine.deleteMany({ where }),
    db.googleToken.deleteMany({ where }),
    db.topic.deleteMany({ where }),
    db.habitLog.deleteMany({ where }),
    db.habit.deleteMany({ where }),
    db.resource.deleteMany({ where }),
    db.prompt.deleteMany({ where }),
    db.demoSession.deleteMany({ where: { id: ownerId } }),
  ]);
}

/** Remove demo sessions older than 24 hours, and the oldest ones beyond the cap. */
export async function purgeDemos() {
  const stale = await db.demoSession.findMany({ where: { createdAt: { lt: new Date(Date.now() - DAY_MS) } }, select: { id: true } });
  const count = await db.demoSession.count();
  const extra = count > MAX_ACTIVE
    ? await db.demoSession.findMany({ orderBy: { createdAt: "asc" }, take: count - MAX_ACTIVE, select: { id: true } })
    : [];
  for (const { id } of [...stale, ...extra]) await deleteOwner(id);
}

export async function createDemo() {
  await purgeDemos();
  const id = `demo_${randomBytes(12).toString("hex")}`;
  const today = todayStr();
  const s = demoSeed(id, today);
  const r = demoRoutines(id, today, s.apps);
  await db.demoSession.create({ data: { id } });
  await db.$transaction([
    db.task.createMany({ data: s.tasks }),
    db.jobApplication.createMany({ data: s.apps }),
    db.prPathway.createMany({ data: s.pathways }),
    db.prRole.createMany({ data: s.roles }),
    db.keyDate.createMany({ data: s.keyDates }),
    db.workPeriod.createMany({ data: s.work }),
    db.jobLead.createMany({ data: r.leads }),
    db.routine.createMany({ data: r.routines }),
    db.routineRun.createMany({ data: r.runs }),
    db.habit.createMany({ data: s.habits }),
    db.habitLog.createMany({ data: s.habitLogs }),
    db.topic.createMany({ data: s.topics }),
    db.resource.createMany({ data: s.resources }),
    db.prompt.createMany({ data: s.prompts }),
  ]);
  await setSetting(id, "habitsSeeded", "1");
  await setSetting(id, "weeklyGoal", "10");
  return id;
}

export async function endDemo(id: string) {
  if (id.startsWith("demo_")) await deleteOwner(id);
}

/** Demo visitors can add rows, but not without limit. */
export const DEMO_ROW_LIMIT = 150;
