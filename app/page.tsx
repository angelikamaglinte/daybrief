import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/viewer";
import { groqEnabled } from "@/lib/groq";
import { currentPeriod, fmtDate, todayStr, type Period } from "@/lib/time";
import { Hero, Kpis, KpiSkeleton } from "@/components/today/hero";
import { SummaryCard } from "@/components/today/summary";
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
    <main id="main" key={period} className="mx-auto grid max-w-[1400px] gap-4 px-4 py-4 md:px-6 md:py-6 lg:grid-cols-3">
      {/* Bento: greeting and numbers on the left, today's timeline in a tall dark card on the right. */}
      <div className="grid content-start gap-4 lg:col-span-2">
        <Hero
          period={period}
          date={fmtDate(todayStr(), { weekday: "long", month: "long", day: "numeric" })}
          greeting={`${GREETING[period]}${first ? `, ${first}` : ""}`}
        />
        <Suspense fallback={<KpiSkeleton />}>
          <Kpis ownerId={ownerId} period={period} />
        </Suspense>
      </div>
      <div className="lg:relative">
        <Suspense fallback={<ScheduleSkeleton />}><ScheduleCard period={period} /></Suspense>
      </div>

      {(groqEnabled() || viewer.demo) && (
        <Suspense fallback={<SectionSkeleton title="Your brief" rows={2} />}>
          <SummaryCard ownerId={ownerId} period={period} demo={viewer.demo} />
        </Suspense>
      )}
      <Suspense fallback={<SectionSkeleton title="Needs your reply" />}><InboxCard /></Suspense>
      <Suspense fallback={<SectionSkeleton title="Due" />}><DueCard ownerId={ownerId} period={period} /></Suspense>
      <Suspense fallback={<SectionSkeleton title="Job search" rows={4} />}><JobSearchCard ownerId={ownerId} demo={viewer.demo} /></Suspense>
      <Suspense fallback={<SectionSkeleton title="Interviews" className="lg:col-span-2" />}><InterviewsCard /></Suspense>
      <Suspense fallback={<SectionSkeleton title="Key dates" />}><DatesOrDoneCard ownerId={ownerId} period={period} /></Suspense>
    </main>
  );
}
