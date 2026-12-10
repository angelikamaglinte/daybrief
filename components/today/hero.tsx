import Link from "next/link";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Orb } from "@/components/art/orb";
import { getInbox, getUpcomingEvents } from "@/lib/google";
import { needsAttention } from "@/lib/google-parse";
import { getApplications, getTasks, getWeeklyGoal } from "@/lib/queries";
import { jobStats } from "@/lib/stats";
import { addDays, todayStr, type Period } from "@/lib/time";

// The light behind the orb shifts with the time of day: amber, orange, then ember-red.
const GLOW: Record<Period, string> = {
  morning: "radial-gradient(60% 140% at 100% 0%, rgb(255 160 60 / 0.35), transparent 70%)",
  afternoon: "radial-gradient(60% 140% at 100% 0%, rgb(242 84 27 / 0.35), transparent 70%)",
  evening: "radial-gradient(60% 140% at 100% 0%, rgb(194 42 26 / 0.4), transparent 70%)",
};

const LINE: Record<Period, string> = {
  morning: "Here’s what’s ahead today.",
  afternoon: "Here’s what’s left of your day.",
  evening: "Wrap up today and get set for tomorrow.",
};

const LABEL: Record<Period, string> = { morning: "Morning", afternoon: "Afternoon", evening: "Evening" };

/** Small segmented switch between the three briefs. */
export function PeriodTabs({ period }: { period: Period }) {
  return (
    <nav aria-label="Choose a brief" className="inline-flex gap-0.5 rounded-lg bg-muted p-0.5">
      {(["morning", "afternoon", "evening"] as const).map((p) => (
        <Link
          key={p}
          href={`/?p=${p}`}
          aria-current={p === period ? "true" : undefined}
          className={cn(
            "inline-flex h-7 items-center rounded-md px-2.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground",
            p === period && "bg-background text-foreground shadow-[0_0_0_1px_var(--border)]"
          )}
        >
          {LABEL[p]}<span className="sr-only"> brief</span>
        </Link>
      ))}
    </nav>
  );
}

/** Greeting with the orb, and the day's numbers in one row underneath (passed in as children). */
export function Hero({ period, greeting, children }: { period: Period; greeting: string; children: React.ReactNode }) {
  return (
    <section
      aria-labelledby="greeting"
      className="relative isolate flex min-h-[188px] flex-col gap-5 overflow-hidden rounded-xl bg-[#140d09] p-5 text-white sm:px-6"
      style={{ backgroundImage: GLOW[period] }}
    >
      <Orb id="hero-orb" className="absolute -right-20 -top-16 -z-10 w-[220px] opacity-60 sm:-right-12 sm:w-[280px] sm:opacity-100" />
      <div className="max-w-md">
        <h1 id="greeting" className="text-[28px] font-semibold leading-tight tracking-tight sm:text-[34px]">{greeting}</h1>
        <p className="mt-1 text-sm text-white/75">{LINE[period]}</p>
      </div>
      <div className="mt-auto">{children}</div>
    </section>
  );
}

function Kpi({ value, label, alert }: { value: React.ReactNode; label: string; alert?: boolean }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-xs text-white/70">{label}</dt>
      <dd className={cn("font-heading text-xl font-semibold leading-tight tabular-nums", alert && "text-[#ff9a5c]")}>{value}</dd>
    </div>
  );
}

const ROW = "flex flex-wrap gap-x-6 gap-y-3";

export function KpiSkeleton() {
  return (
    <div className={ROW} aria-busy="true" aria-label="Loading summary">
      {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-9 w-20 bg-white/10" />)}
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
    <dl className={ROW}>
      <Kpi value={interviewsToday} label={period === "evening" ? (interviewsToday === 1 ? "Interview tomorrow" : "Interviews tomorrow") : interviewsToday === 1 ? "Interview today" : "Interviews today"} />
      <Kpi value={mail.ok ? needsAttention(mail.data).length : "–"} label="Emails to answer" />
      <Kpi value={open.length} label={overdue ? `Tasks due, ${overdue} overdue` : "Tasks due"} alert={overdue > 0} />
      <Kpi value={s.today} label="Applied today" />
      <Kpi value={`${s.thisWeek} of ${goal}`} label="Applied this week" />
    </dl>
  );
}
