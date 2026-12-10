import "server-only";
import { db } from "../db";
import { groqChat, groqEnabled } from "../groq";
import { syncStep } from "../job-sync";
import { getWeeklyGoal } from "../queries";
import { addDays, todayStr } from "../time";
import { checkinStats, fallbackPriorities } from "./review";

export type CheckinData = ReturnType<typeof checkinStats> & { savedLeads: number; closingSoon: number; priorities: string[]; priorityBy: "ai" | "rules" };

/** Sunday check-in: catch up the Gmail job sync, then count the week and write priorities. */
export async function runCheckin(ownerId: string, token: string | null): Promise<{ data: CheckinData; summary: string }> {
  if (token) {
    // Bring Jobs up to date first, for at most ~25 seconds.
    const until = Date.now() + 25_000;
    while (Date.now() < until) {
      const r = await syncStep(ownerId, true, token).catch(() => null);
      if (!r || !r.ok || r.done) break;
    }
  }
  const today = todayStr();
  const [apps, goal, saved] = await Promise.all([
    db.jobApplication.findMany({ where: { ownerId, appliedOn: { gte: addDays(today, -60) } } }),
    getWeeklyGoal(ownerId),
    db.jobLead.findMany({ where: { ownerId, status: "saved" }, select: { closesOn: true } }),
  ]);
  const stats = checkinStats(apps, today, goal);
  const closingSoon = saved.filter((l) => l.closesOn && l.closesOn <= addDays(today, 7)).length;

  let priorities: string[] | null = null;
  if (groqEnabled()) {
    try {
      const out = await groqChat(
        "You are a supportive career coach. From this week's job search numbers, write exactly 3 short, concrete priorities for next week (each under 22 words). No greetings. Reply as JSON: {\"priorities\":[\"\",\"\",\"\"]}",
        JSON.stringify({ applied: stats.count, goal, lastWeek: stats.lastWeek, perDay: stats.perDay, followUps: stats.followUps.map((f) => f.title), savedLeads: saved.length, closingSoon }),
        true
      );
      const p = (JSON.parse(out) as { priorities?: unknown[] }).priorities?.filter((x): x is string => typeof x === "string").slice(0, 3);
      if (p?.length) priorities = p.map((x) => x.slice(0, 200));
    } catch {}
  }
  const data: CheckinData = {
    ...stats, savedLeads: saved.length, closingSoon,
    priorities: priorities ?? fallbackPriorities(stats, saved.length, closingSoon), priorityBy: priorities ? "ai" : "rules",
  };
  return { data, summary: `${stats.count} of ${goal} applications, ${stats.followUps.length} follow-ups due` };
}
