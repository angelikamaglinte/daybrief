import "server-only";
import type { Routine } from "@prisma/client";
import { db, getSetting, setSetting } from "../db";
import { backgroundAccessToken } from "../token-store";
import { clockNow, dow, todayStr } from "../time";
import { runAdminReview } from "./admin-review";
import { runCheckin } from "./checkin";
import { runJobSearch } from "./job-search";
import { KINDS, ROUTINE_INFO, isDue, type Kind } from "./schedule";

/** Create the three routines the first time, with the schedule you had in ChatGPT. */
export async function ensureRoutines(ownerId: string): Promise<Routine[]> {
  const have = await db.routine.findMany({ where: { ownerId } });
  const missing = KINDS.filter((k) => !have.some((r) => r.kind === k));
  if (!missing.length) return sortRoutines(have);
  await db.routine.createMany({
    data: missing.map((kind) => ({ ownerId, kind, days: ROUTINE_INFO[kind].days.join(","), time: ROUTINE_INFO[kind].time })),
    skipDuplicates: true,
  });
  // Your weekly goal from ChatGPT, unless you've already set one here.
  if (!have.length && !(await getSetting(ownerId, "weeklyGoal", ""))) await setSetting(ownerId, "weeklyGoal", "15");
  return sortRoutines(await db.routine.findMany({ where: { ownerId } }));
}

const sortRoutines = (rs: Routine[]) => [...rs].sort((a, b) => KINDS.indexOf(a.kind as Kind) - KINDS.indexOf(b.kind as Kind));

const STALE_MS = 5 * 60 * 1000;

export type RunOutcome = { ok: boolean; status: string; summary: string };

/** Run one routine now and record the run. */
export async function runRoutine(ownerId: string, kind: Kind, trigger: "schedule" | "manual"): Promise<RunOutcome> {
  // A run that never finished (the server stopped it) shows as failed.
  await db.routineRun.updateMany({
    where: { ownerId, status: "running", startedAt: { lt: new Date(Date.now() - STALE_MS) } },
    data: { status: "failed", summary: "Stopped before it finished. Try Run now.", finishedAt: new Date() },
  });
  const run = await db.routineRun.create({ data: { ownerId, kind, trigger } });
  const finish = async (status: string, summary: string, data?: unknown) => {
    await db.routineRun.update({ where: { id: run.id }, data: { status, summary: summary.slice(0, 300), data: data === undefined ? null : JSON.stringify(data), finishedAt: new Date() } });
    return { ok: status === "done", status, summary };
  };
  try {
    if (kind === "jobSearch") {
      const s = await runJobSearch(ownerId);
      const parts = [`${s.checked} postings checked`, `${s.added} new`];
      if (s.duplicates) parts.push(`${s.duplicates} seen before or duplicates`);
      if (s.applied) parts.push(`${s.applied} already applied`);
      if (s.searchesLeft !== null) parts.push(`${s.searchesLeft} free searches left this month`);
      if (s.errors.length) parts.push(`${s.errors.length} search${s.errors.length === 1 ? "" : "es"} failed`);
      return finish("done", parts.join(", "), s);
    }
    const t = await backgroundAccessToken(ownerId);
    if (kind === "adminReview") {
      if (!t.ok) return finish("signin", t.reason === "expired" ? "Google access expired. Sign out and sign in again to reconnect." : "No Google access saved yet. Sign out and sign in again so routines can read Gmail.");
      const r = await runAdminReview(ownerId, t.token);
      return finish("done", r.summary, r.data);
    }
    const r = await runCheckin(ownerId, t.ok ? t.token : null);
    return finish("done", r.summary + (t.ok ? "" : " (Gmail not re-checked: sign in again to reconnect)"), r.data);
  } catch (e) {
    return finish("failed", (e as Error).message || "Something went wrong.");
  }
}

/** Claim today's scheduled run, so two ticks at once don't both start it. */
async function claim(r: Routine, today: string) {
  const n = await db.routine.updateMany({ where: { id: r.id, OR: [{ lastRunOn: null }, { lastRunOn: { not: today } }] }, data: { lastRunOn: today } });
  return n.count === 1;
}

/** Run what's due for one owner, until the time budget is spent. Returns the kinds that ran. */
export async function runDueFor(ownerId: string, budgetMs: number, max = 3): Promise<Kind[]> {
  const started = Date.now();
  const today = todayStr();
  const ran: Kind[] = [];
  for (const r of await ensureRoutines(ownerId)) {
    if (ran.length >= max || Date.now() - started > budgetMs) break;
    if (!isDue(r, today, dow(today), clockNow())) continue;
    if (!(await claim(r, today))) continue;
    await runRoutine(ownerId, r.kind as Kind, "schedule");
    ran.push(r.kind as Kind);
  }
  return ran;
}

/** The scheduler's tick: every owner with routines (demo visitors never run any). */
export async function runAllDue(budgetMs: number) {
  const started = Date.now();
  const owners = await db.routine.findMany({ where: { enabled: true, NOT: { ownerId: { startsWith: "demo_" } } }, distinct: ["ownerId"], select: { ownerId: true } });
  const out: Record<string, Kind[]> = {};
  for (const { ownerId } of owners) {
    const left = budgetMs - (Date.now() - started);
    if (left <= 0) break;
    out[ownerId] = await runDueFor(ownerId, left);
  }
  return out;
}
