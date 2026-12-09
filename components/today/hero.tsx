import Link from "next/link";
import { CalendarClock, ListTodo, Mail, Send, Target, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";
import { Orb } from "@/components/art/orb";
import { getInbox, getUpcomingEvents } from "@/lib/google";
import { needsAttention } from "@/lib/google-parse";
import { getApplications, getTasks, getWeeklyGoal } from "@/lib/queries";
import { jobStats } from "@/lib/stats";
import { addDays, todayStr, type Period } from "@/lib/time";

// The glow shifts with the time of day: amber in the morning, orange after lunch, ember-red at night.
const GLOW: Record<Period, string> = {
  morning: "radial-gradient(90% 120% at 88% 10%, #ffb14a 0%, #ff7a1a 28%, transparent 62%), radial-gradient(70% 90% at 70% 110%, #c2410c 0%, transparent 60%)",
  afternoon: "radial-gradient(90% 120% at 88% 10%, #ff8a3d 0%, #f2541b 30%, transparent 62%), radial-gradient(70% 90% at 70% 110%, #b42a0a 0%, transparent 60%)",
  evening: "radial-gradient(90% 120% at 88% 10%, #ff6a3d 0%, #c22a1a 30%, transparent 62%), radial-gradient(70% 90% at 65% 110%, #6b1d4f 0%, transparent 60%)",
};

const LINE: Record<Period, string> = {
  morning: "Here’s what’s ahead today.",
  afternoon: "Here’s what’s left of your day.",
  evening: "Wrap up today and get set for tomorrow.",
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
            "inline-flex h-10 items-center rounded-full border border-white/25 bg-white/5 px-4 text-sm font-medium text-white backdrop-blur transition hover:bg-white/15",
            p === period && "border-transparent bg-white text-neutral-950 hover:bg-white"
          )}
        >
          {LABEL[p]}
        </Link>
      ))}
    </nav>
  );
}

export function Hero({ period, date, greeting }: { period: Period; date: string; greeting: string }) {
  return (
    <section
      aria-labelledby="greeting"
      className="relative isolate overflow-hidden rounded-[1.75rem] bg-[#140d09] p-6 text-white sm:p-8 lg:min-h-[300px]"
      style={{ backgroundImage: GLOW[period] }}
    >
      {/* Frosted glass panes behind the orb, for depth. */}
      <div aria-hidden className="absolute -right-6 top-10 -z-10 hidden h-40 w-32 rotate-12 rounded-3xl border border-white/20 bg-white/10 backdrop-blur-md sm:block lg:right-48" />
      <Orb id="hero-orb" className="absolute -right-24 -top-10 -z-10 w-[300px] opacity-70 sm:-right-10 sm:w-[360px] sm:opacity-100 lg:-right-24 lg:top-1/2 lg:w-[400px] lg:-translate-y-1/2 xl:-right-12" />
      <div className="relative flex h-full max-w-lg flex-col gap-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-white/75">{date}</p>
          <h1 id="greeting" className="mt-3 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-5xl xl:text-[3.25rem]">{greeting}</h1>
          <p className="mt-3 text-base text-white/80 sm:text-lg">{LINE[period]}</p>
        </div>
        <div className="mt-auto"><PeriodTabs period={period} /></div>
      </div>
    </section>
  );
}

function Kpi({ icon: Icon, value, label, alert, suffix }: { icon: LucideIcon; value: React.ReactNode; label: string; alert?: boolean; suffix?: string }) {
  return (
    <div className="flex flex-col gap-4 rounded-[1.5rem] bg-card p-4 shadow-[0_1px_2px_rgb(30_20_10/0.04)] ring-1 ring-black/[0.04] dark:ring-white/[0.06] sm:p-5">
      <span aria-hidden className={cn("grid size-10 place-items-center rounded-xl bg-foreground text-background", alert && "bg-brand text-white")}>
        <Icon className="size-5" />
      </span>
      <div>
        <p className="font-heading text-3xl font-semibold tabular-nums leading-none tracking-tight sm:text-[2.25rem]">
          {value}{suffix && <span className="text-base font-medium text-muted-foreground">{suffix}</span>}
        </p>
        <p className="mt-1.5 text-sm text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

const GRID = "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:gap-4 xl:grid-cols-5";

export function KpiSkeleton() {
  return (
    <div className={GRID} aria-busy="true" aria-label="Loading summary">
      {Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-[136px] rounded-[1.5rem]" />)}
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
    <div className={GRID}>
      <Kpi icon={CalendarClock} value={interviewsToday} label={period === "evening" ? "Interviews tomorrow" : "Interviews today"} alert={interviewsToday > 0} />
      <Kpi icon={Mail} value={mail.ok ? needsAttention(mail.data).length : "–"} label="Emails to answer" />
      <Kpi icon={ListTodo} value={open.length} label={overdue ? `Tasks due, ${overdue} overdue` : "Tasks due"} alert={overdue > 0} />
      <Kpi icon={Send} value={s.today} label="Applied today" />
      <Kpi icon={Target} value={s.thisWeek} suffix={` / ${goal}`} label="Applied this week" />
    </div>
  );
}
