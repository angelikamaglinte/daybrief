import Link from "next/link";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { getInbox, getUpcomingEvents } from "@/lib/google";
import { needsAttention } from "@/lib/google-parse";
import { getApplications, getTasks, getWeeklyGoal } from "@/lib/queries";
import { jobStats } from "@/lib/stats";
import { addDays, todayStr, type Period } from "@/lib/time";

export const PERIOD_STYLE: Record<Period, string> = {
  morning: "bg-sky-100 text-slate-950 dark:bg-sky-950 dark:text-sky-50",
  afternoon: "bg-[#1240e0] text-white",
  evening: "bg-slate-950 text-slate-50 dark:bg-black",
};

const TAB_ACTIVE: Record<Period, string> = {
  morning: "bg-slate-950 text-white dark:bg-sky-50 dark:text-sky-950",
  afternoon: "bg-white text-[#1240e0]",
  evening: "bg-white text-slate-950",
};
const LABEL: Record<Period, string> = { morning: "Morning brief", afternoon: "Afternoon brief", evening: "Evening brief" };

export function PeriodTabs({ period }: { period: Period }) {
  return (
    <nav aria-label="Choose a brief" className="flex flex-wrap gap-2">
      {(["morning", "afternoon", "evening"] as const).map((p) => (
        <Link
          key={p}
          href={`/?p=${p}`}
          aria-current={p === period ? "true" : undefined}
          className={cn(
            "inline-flex h-10 items-center rounded-full border border-current/40 px-4 text-sm font-medium transition hover:bg-white/10",
            p === period && cn("border-transparent", TAB_ACTIVE[period])
          )}
        >
          {LABEL[p]}
        </Link>
      ))}
    </nav>
  );
}

const TILE: Record<Period, string> = {
  morning: "bg-white/70 dark:bg-white/5",
  afternoon: "bg-white/10",
  evening: "bg-white/10",
};
// Numbers stay the same colour on every tile; a small dot flags the ones that need attention.
const ALERT: Record<Period, string> = {
  morning: "bg-[#c2341a] dark:bg-[#ff9b85]",
  afternoon: "bg-[#ff9b85]",
  evening: "bg-[#ff9b85]",
};

function Kpi({ period, value, label, alert, suffix }: { period: Period; value: React.ReactNode; label: string; alert?: boolean; suffix?: string }) {
  return (
    <div className={cn("rounded-xl p-3 sm:p-4", TILE[period])}>
      <p className="font-heading text-3xl font-semibold tabular-nums leading-none sm:text-4xl">
        {value}{suffix && <span className="text-base font-medium opacity-90">{suffix}</span>}
      </p>
      <p className="mt-1.5 flex items-center gap-1.5 text-sm opacity-85">
        {alert && <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full", ALERT[period])} />}
        {label}
      </p>
    </div>
  );
}

export function KpiSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5" aria-busy="true" aria-label="Loading summary">
      {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-[88px] rounded-xl bg-white/40 dark:bg-white/10" />)}
    </div>
  );
}

export async function Kpis({ ownerId, period }: { ownerId: string; period: Period }) {
  const today = todayStr();
  const horizon = period === "evening" ? addDays(today, 1) : today;
  const [cal, mail, tasks, apps, goal] = await Promise.all([getUpcomingEvents(), getInbox(), getTasks(ownerId), getApplications(ownerId), getWeeklyGoal(ownerId)]);
  const interviewsToday = cal.ok ? cal.data.filter((e) => e.interview && e.day === horizon).length : 0;
  const open = tasks.filter((t) => !t.done && t.due && t.due <= horizon);
  const overdue = open.filter((t) => t.due! < today).length;
  const s = jobStats(apps, today);
  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
      <Kpi period={period} value={interviewsToday} label={period === "evening" ? "Interviews tomorrow" : "Interviews today"} alert={interviewsToday > 0} />
      <Kpi period={period} value={mail.ok ? needsAttention(mail.data).length : "–"} label="Emails to answer" />
      <Kpi period={period} value={open.length} label={overdue ? `Tasks due, ${overdue} overdue` : "Tasks due"} alert={overdue > 0} />
      <Kpi period={period} value={s.today} label="Applied today" />
      <Kpi period={period} value={s.thisWeek} suffix={` / ${goal}`} label="Applied this week" />
    </div>
  );
}
