import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Card, CardContent } from "@/components/ui/card";
import { ActionButton } from "@/components/action-button";
import { CardHead, pill } from "@/components/card-head";
import { Empty, PageShell } from "@/components/page-shell";
import { BackgroundSwitch, RoutineSwitch, ScheduleForm } from "@/components/routines/controls";
import { ProfileForm } from "@/components/routines/profile-form";
import { CheckinCard, WeeklyReviewCard } from "@/components/routines/results";
import { db, getSetting } from "@/lib/db";
import { getWeeklyGoal } from "@/lib/queries";
import { runRoutineNow } from "@/lib/routine-actions";
import { jsearchEnabled } from "@/lib/routines/job-search";
import { PROFILE_KEY, parseProfile } from "@/lib/routines/profile";
import { ensureRoutines } from "@/lib/routines/run";
import { ROUTINE_INFO, describeDays, fmtClock, parseDays, type Kind } from "@/lib/routines/schedule";
import { fmtDate, relDay, todayStr, TZ } from "@/lib/time";
import { backgroundAccessOn, storedTokenInfo } from "@/lib/token-store";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Routines" };
export const dynamic = "force-dynamic";
export const maxDuration = 60; // Run now runs the routine from this page

const STATUS: Record<string, { label: string; cls: string }> = {
  done: { label: "Done", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200" },
  failed: { label: "Failed", cls: "bg-red-100 text-red-800 dark:bg-red-500/15 dark:text-red-200" },
  signin: { label: "Needs sign-in", cls: "bg-brand/15 text-brand-ink dark:text-brand" },
  running: { label: "Running", cls: "bg-muted text-muted-foreground" },
};

const dayOf = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
const when = (d: Date, today: string) =>
  `${relDay(dayOf(d), today)}, ${d.toLocaleTimeString("en-US", { timeZone: TZ, hour: "numeric", minute: "2-digit" })}`;

export default async function Routines() {
  const viewer = await getViewer();
  if (!viewer) redirect("/signin");
  const owner = viewer.ownerId;
  const today = todayStr();
  const [routines, runs, profileJson, goal, tokenInfo, bgOn, openTasks] = await Promise.all([
    ensureRoutines(owner),
    db.routineRun.findMany({ where: { ownerId: owner }, orderBy: { startedAt: "desc" }, take: 12 }),
    getSetting(owner, PROFILE_KEY, ""),
    getWeeklyGoal(owner),
    viewer.demo ? null : storedTokenInfo(owner),
    viewer.demo ? true : backgroundAccessOn(owner),
    db.task.findMany({ where: { ownerId: owner, done: false }, select: { title: true } }),
  ]);
  const profile = parseProfile(profileJson);
  const open = new Set(openTasks.map((t) => t.title));
  const lastOf = (k: string) => runs.find((r) => r.kind === k && r.status !== "running");
  const review = runs.find((r) => r.kind === "adminReview" && r.status === "done" && r.data);
  const checkin = runs.find((r) => r.kind === "careerCheckin" && r.status === "done" && r.data);
  const source = jsearchEnabled();
  const zone = TZ.split("/").pop()!.replace(/_/g, " ");

  return (
    <PageShell
      title="Routines"
      description={`What used to be your ChatGPT scheduled tasks. Times are ${zone} time; if a run is missed, it happens the next time you open DayBrief that day.`}
    >
      <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className="grid content-start gap-3">
          <Card>
            <CardHead title="Scheduled" desc={`${routines.length} routines`} />
            <CardContent>
              <ul>
                {routines.map((r) => {
                  const info = ROUTINE_INFO[r.kind as Kind];
                  const last = lastOf(r.kind);
                  const days = parseDays(r.days);
                  const blocked = r.kind === "jobSearch" && !source && !viewer.demo;
                  return (
                    <li key={r.id} className="grid gap-x-4 gap-y-2 border-t py-3 first:border-t-0 first:pt-0 sm:grid-cols-[minmax(0,1fr)_9rem_11rem_auto]">
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-medium">{info.name}</div>
                        <div className="text-xs text-muted-foreground">{info.blurb}{info.needsGoogle ? ". Reads Gmail." : "."}</div>
                        {blocked && <div className="text-xs text-brand-ink dark:text-brand">Needs a JSearch key in Vercel to run.</div>}
                      </div>
                      <div className="text-[13px]">
                        <div>{describeDays(days)}</div>
                        <div className="text-xs text-muted-foreground">{fmtClock(r.time)}{r.kind === "adminReview" && days.includes(1) ? ", Mon: start of week" : ""}</div>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {last ? (
                          <>
                            Last: {when(last.finishedAt ?? last.startedAt, today)}
                            <div className={cn("text-foreground", last.status !== "done" && "text-brand-ink dark:text-brand")}>
                              {last.status === "done" ? last.summary.split(", ").slice(0, 2).join(", ") : STATUS[last.status]?.label}
                            </div>
                          </>
                        ) : "Hasn't run yet"}
                      </div>
                      <div className="flex items-center gap-2 sm:justify-end">
                        <ActionButton action={runRoutineNow.bind(null, r.kind)} variant="outline" size="sm" className="h-7" disabled={viewer.demo || blocked} pendingLabel="Running…">
                          Run now<span className="sr-only">: {info.name}</span>
                        </ActionButton>
                        <RoutineSwitch kind={r.kind} enabled={r.enabled} name={info.name} disabled={viewer.demo} />
                      </div>
                      {!viewer.demo && (
                        <div className="sm:col-span-4">
                          <ScheduleForm kind={r.kind} days={days} time={r.time} enabled={r.enabled} name={info.name} />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHead title="Recent runs" />
            <CardContent>
              {runs.length ? (
                <ul>
                  {runs.map((r) => {
                    const st = STATUS[r.status] ?? STATUS.failed;
                    return (
                      <li key={r.id} className="flex items-start gap-3 border-t py-2 first:border-t-0 first:pt-0">
                        <span className={cn("mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-xs font-medium", st.cls)}>{st.label}</span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[13.5px] font-medium">{ROUTINE_INFO[r.kind as Kind]?.name ?? r.kind}</div>
                          <div className="text-xs text-muted-foreground">
                            {when(r.startedAt, today)}{r.trigger === "manual" ? " (Run now)" : ""}{r.summary ? `: ${r.summary}` : ""}
                          </div>
                        </div>
                        {r.kind === "jobSearch" && r.status === "done" && <Link href="/jobs?tab=leads" className={pill}>Leads</Link>}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <Empty>No runs yet. Each routine runs on its schedule, or press Run now.</Empty>
              )}
            </CardContent>
          </Card>

          {(review || checkin) && (
            <div className="grid gap-3 xl:grid-cols-2">
              {review && <WeeklyReviewCard run={review} openTasks={open} />}
              {checkin && <CheckinCard run={checkin} openTasks={open} />}
            </div>
          )}
        </div>

        <div className="grid content-start gap-3">
          <Card>
            <CardHead title="Search profile" desc="For the daily job search" />
            <CardContent><ProfileForm profile={profile} goal={goal} /></CardContent>
          </Card>

          {!viewer.demo && (
            <Card>
              <CardHead title="Background access" action={<BackgroundSwitch on={bgOn} />} />
              <CardContent className="grid gap-2 text-[13px] text-muted-foreground">
                <p>
                  To read Gmail on schedule while you&apos;re signed out, DayBrief keeps your Google refresh token, encrypted.
                  {tokenInfo ? ` Saved ${fmtDate(dayOf(tokenInfo.savedAt))}.` : bgOn ? " Nothing saved yet: sign out and sign in again." : " Off: nothing is stored."}
                </p>
                <p>Turning this off deletes it. The weekly review then pauses; the job search and check-in keep running.</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </PageShell>
  );
}
