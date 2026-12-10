import { db } from "@/lib/db";
import { CheckinCard, WeeklyReviewCard } from "@/components/routines/results";

const RECENT_MS = 36 * 60 * 60 * 1000;

/** The weekly review and Sunday check-in, on Today for a day and a half after they run. */
export async function RoutineCards({ ownerId }: { ownerId: string }) {
  const since = new Date(Date.now() - RECENT_MS);
  const [review, checkin, open] = await Promise.all([
    db.routineRun.findFirst({ where: { ownerId, kind: "adminReview", status: "done", finishedAt: { gte: since } }, orderBy: { startedAt: "desc" } }),
    db.routineRun.findFirst({ where: { ownerId, kind: "careerCheckin", status: "done", finishedAt: { gte: since } }, orderBy: { startedAt: "desc" } }),
    db.task.findMany({ where: { ownerId, done: false }, select: { title: true } }),
  ]);
  if (!review?.data && !checkin?.data) return null;
  const titles = new Set(open.map((t) => t.title));
  return (
    <>
      {review?.data && <WeeklyReviewCard run={review} openTasks={titles} className={checkin?.data ? "md:col-span-2 lg:col-span-2" : "md:col-span-2 lg:col-span-3"} />}
      {checkin?.data && <CheckinCard run={checkin} openTasks={titles} className={review?.data ? "md:col-span-2 lg:col-span-1" : "md:col-span-2 lg:col-span-3"} />}
    </>
  );
}
