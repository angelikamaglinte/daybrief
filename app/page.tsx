import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/viewer";
import { groqEnabled } from "@/lib/groq";
import { currentPeriod, fmtDate, todayStr, type Period } from "@/lib/time";
import { Kpis, KpiSkeleton, PeriodTabs, PERIOD_STYLE } from "@/components/today/hero";
import { SummaryCard } from "@/components/today/summary";
import { DatesOrDoneCard, DueCard, InboxCard, InterviewsCard, JobSearchCard, ScheduleCard, SectionSkeleton } from "@/components/today/sections";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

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
    <main id="main" key={period}>
      <section className={cn("pb-6 pt-8 sm:pb-8 sm:pt-10", PERIOD_STYLE[period])}>
        <div className="mx-auto grid max-w-6xl gap-5 px-4">
          <div>
            <p className="font-medium opacity-80">{fmtDate(todayStr(), { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</p>
            <h1 className="mt-1 text-4xl font-semibold tracking-tight sm:text-5xl">{GREETING[period]}{first ? `, ${first}` : ""}</h1>
          </div>
          <PeriodTabs period={period} />
          <Suspense fallback={<KpiSkeleton />}>
            <Kpis ownerId={ownerId} period={period} />
          </Suspense>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl items-start gap-4 px-4 py-6 md:grid-cols-2 lg:grid-cols-3">
        {(groqEnabled() || viewer.demo) && (
          <Suspense fallback={<SectionSkeleton title="Your brief" rows={2} />}>
            <SummaryCard ownerId={ownerId} period={period} demo={viewer.demo} />
          </Suspense>
        )}
        <Suspense fallback={<SectionSkeleton title="Schedule" rows={5} />}><ScheduleCard period={period} /></Suspense>
        <Suspense fallback={<SectionSkeleton title="Needs your reply" />}><InboxCard /></Suspense>
        <Suspense fallback={<SectionSkeleton title="Due" />}><DueCard ownerId={ownerId} period={period} /></Suspense>
        <Suspense fallback={<SectionSkeleton title="Job search" rows={4} />}><JobSearchCard ownerId={ownerId} /></Suspense>
        <Suspense fallback={<SectionSkeleton title="Interviews" />}><InterviewsCard /></Suspense>
        <Suspense fallback={<SectionSkeleton title="Key dates" />}><DatesOrDoneCard ownerId={ownerId} period={period} /></Suspense>
      </div>
    </main>
  );
}
