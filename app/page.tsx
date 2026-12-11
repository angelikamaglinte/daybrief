import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/viewer";
import { groqEnabled } from "@/lib/groq";
import { currentPeriod, fmtDate, todayStr, type Period } from "@/lib/time";
import { Hero, Kpis, KpiSkeleton, PeriodTabs } from "@/components/today/hero";
import { SummaryCard } from "@/components/today/summary";
import { RoutineCards } from "@/components/today/routine-cards";
import { StreaksCard } from "@/components/today/streaks";
import { DatesOrDoneCard, DueCard, InboxCard, InterviewsCard, JobSearchCard, ScheduleCard, ScheduleSkeleton, SectionSkeleton } from "@/components/today/sections";

export const dynamic = "force-dynamic";
export const maxDuration = 60; // the Gmail job sync runs from this page too

const GREETING: Record<Period, string> = { morning: "Good morning", afternoon: "Good afternoon", evening: "Good evening" };

export default async function Today({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/signin");
  const { p } = await searchParams;
  const period: Period = p === "morning" || p === "afternoon" || p === "evening" ? p : currentPeriod();
  const given = viewer.name?.trim().split(/\s+/)[0];
  const first = given ? given.charAt(0).toLocaleUpperCase() + given.slice(1) : undefined;
  const { ownerId } = viewer;

  return (
    <main id="main" key={period} className="mx-auto grid max-w-[1400px] gap-3 px-4 pt-3 pb-8 md:grid-cols-2 md:px-5 lg:grid-cols-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 md:col-span-2 lg:col-span-3">
        <p className="text-[15px] font-semibold">Today</p>
        <p className="text-[13px] text-muted-foreground">{fmtDate(todayStr(), { weekday: "long", month: "long", day: "numeric" })}</p>
        <div className="ml-auto"><PeriodTabs period={period} /></div>
      </div>
      {/* Bento: greeting, numbers and brief on the left; today's timeline in a tall dark card on the right. */}
      <div className="grid content-start gap-3 md:col-span-2">
        <Hero period={period} greeting={`${GREETING[period]}${first ? `, ${first}` : ""}`}>
          <Suspense fallback={<KpiSkeleton />}><Kpis ownerId={ownerId} period={period} /></Suspense>
        </Hero>
        {(groqEnabled() || viewer.demo) && (
          <Suspense fallback={<SectionSkeleton title="Your brief" rows={2} />}>
            <SummaryCard ownerId={ownerId} period={period} demo={viewer.demo} />
          </Suspense>
        )}
      </div>
      <div className="min-h-[320px] md:col-span-2 lg:col-span-1 lg:relative">
        <Suspense fallback={<ScheduleSkeleton />}><ScheduleCard period={period} /></Suspense>
      </div>

      <Suspense fallback={<SectionSkeleton title="Needs your reply" />}><InboxCard /></Suspense>
      <Suspense fallback={<SectionSkeleton title="Due" />}><DueCard ownerId={ownerId} period={period} /></Suspense>
      <Suspense fallback={<SectionSkeleton title="Streaks" rows={5} />}><StreaksCard ownerId={ownerId} /></Suspense>
      <Suspense fallback={<SectionSkeleton title="Job search" rows={4} />}><JobSearchCard ownerId={ownerId} demo={viewer.demo} /></Suspense>
      <Suspense fallback={<SectionSkeleton title="Interviews" />}><InterviewsCard /></Suspense>
      <Suspense fallback={<SectionSkeleton title="Key dates" />}><DatesOrDoneCard ownerId={ownerId} period={period} /></Suspense>
      <Suspense fallback={null}><RoutineCards ownerId={ownerId} /></Suspense>
    </main>
  );
}
