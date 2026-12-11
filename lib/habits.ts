import "server-only";
import { db, getSetting, setSetting } from "./db";
import { DEFAULT_HABITS, streakOf, lastDays, type HabitKind } from "./streaks";
import { getApplications } from "./queries";
import { addDays, todayStr } from "./time";

const SEEDED = "habitsSeeded";

/** Your habits with their streaks. Adds the default ones the first time, and logs today's visit. */
export async function getStreaks(ownerId: string, { visit = false } = {}) {
  const today = todayStr();
  if ((await getSetting(ownerId, SEEDED)) !== "1") {
    await setSetting(ownerId, SEEDED, "1");
    if (!(await db.habit.count({ where: { ownerId } }))) {
      await db.habit.createMany({ data: DEFAULT_HABITS.map((h, i) => ({ ownerId, name: h.name, kind: h.kind, restWeekends: !!h.restWeekends, position: i })) });
    }
  }
  const habits = await db.habit.findMany({ where: { ownerId }, orderBy: [{ position: "asc" }, { createdAt: "asc" }] });
  if (visit) {
    const v = habits.find((h) => h.kind === "visits");
    if (v) await db.habitLog.createMany({ data: [{ habitId: v.id, ownerId, day: today }], skipDuplicates: true });
  }
  const since = addDays(today, -400);
  const [logs, apps] = await Promise.all([
    db.habitLog.findMany({ where: { ownerId, day: { gte: since } }, select: { habitId: true, day: true } }),
    habits.some((h) => h.kind === "applications") ? getApplications(ownerId) : Promise.resolve([]),
  ]);
  const appDays = apps.map((a) => a.appliedOn).filter((d) => d >= since);
  return habits.map((h) => {
    const days = h.kind === "applications" ? appDays : logs.filter((l) => l.habitId === h.id).map((l) => l.day);
    return {
      id: h.id,
      name: h.name,
      kind: h.kind as HabitKind,
      restWeekends: h.restWeekends,
      ...streakOf(days, today, h.restWeekends),
      week: lastDays(days, today, 7),
    };
  });
}

export type StreakRow = Awaited<ReturnType<typeof getStreaks>>[number];
