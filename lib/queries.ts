import "server-only";
import { cache } from "react";
import { db, getSetting } from "./db";

// Per-request cached reads, so several streamed sections share one query.
export const getTasks = cache((ownerId: string) =>
  db.task.findMany({ where: { ownerId }, orderBy: [{ done: "asc" }, { due: "asc" }, { createdAt: "desc" }] })
);
export const getApplications = cache((ownerId: string) =>
  db.jobApplication.findMany({ where: { ownerId }, orderBy: [{ appliedOn: "desc" }, { createdAt: "desc" }] })
);
export const getKeyDates = cache((ownerId: string) => db.keyDate.findMany({ where: { ownerId }, orderBy: { date: "asc" } }));
export const getWeeklyGoal = cache(async (ownerId: string) => Number(await getSetting(ownerId, "weeklyGoal", "10")) || 10);
