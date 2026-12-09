import Link from "next/link";
import { ArrowUpRight, CalendarHeart, Inbox, ListChecks, Briefcase, Hourglass, CheckCheck, Video, type LucideIcon } from "lucide-react";
import { Card, CardContent, CardDescription, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { TaskCheck } from "@/components/task-check";
import { Empty, ErrorNote } from "@/components/page-shell";
import { getInbox, getUpcomingEvents, type CalEvent } from "@/lib/google";
import { needsAttention } from "@/lib/google-parse";
import { getApplications, getKeyDates, getTasks, getWeeklyGoal } from "@/lib/queries";
import { jobStats } from "@/lib/stats";
import { addDays, diffDays, fmtDate, fmtTime, relDay, todayStr, type Period } from "@/lib/time";
import type { Task } from "@prisma/client";

const external = { target: "_blank", rel: "noreferrer" } as const;

/** Card heading with an icon tile, title, subtitle and an optional pill link on the right. */
function Head({ icon: Icon, title, desc, action }: { icon: LucideIcon; title: React.ReactNode; desc?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 px-(--card-spacing)">
      <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-xl bg-foreground text-background"><Icon className="size-5" /></span>
      <div className="min-w-0 flex-1">
        <CardTitle className="text-[17px]">{title}</CardTitle>
        {desc && <CardDescription>{desc}</CardDescription>}
      </div>
      {action}
    </div>
  );
}

const pill = "inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-muted px-3 text-sm font-medium text-foreground transition-colors hover:bg-foreground hover:text-background";

export function SectionSkeleton({ rows = 3, title, className }: { rows?: number; title: string; className?: string }) {
  return (
    <Card aria-busy="true" aria-label={`Loading ${title}`} className={className}>
      <div className="flex items-center gap-3 px-(--card-spacing)"><Skeleton className="size-10 rounded-xl" /><CardTitle className="text-[17px]">{title}</CardTitle></div>
      <CardContent className="grid gap-3">
        {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
      </CardContent>
    </Card>
  );
}

/** Events shown for the chosen brief: whole day (morning), what's left (afternoon) or tomorrow (evening). */
function eventsFor(period: Period, events: CalEvent[], today: string) {
  const now = Date.now();
  if (period === "evening") return events.filter((e) => e.day === addDays(today, 1));
  const todays = events.filter((e) => e.day === today);
  return period === "afternoon" ? todays.filter((e) => e.allDay || new Date(e.end).getTime() > now) : todays;
}

const DARK = "rounded-[1.75rem] bg-[#151210] text-white ring-1 ring-white/[0.06] dark:bg-[#0c0a09]";

export function ScheduleSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading schedule" className={cn(DARK, "grid gap-3 p-6 lg:absolute lg:inset-0")}>
      <Skeleton className="h-6 w-40 bg-white/10" />
      {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-12 bg-white/10" />)}
    </div>
  );
}

export async function ScheduleCard({ period }: { period: Period }) {
  const today = todayStr();
  const cal = await getUpcomingEvents();
  const shown = cal.ok ? eventsFor(period, cal.data, today) : [];
  const now = Date.now();
  const title = period === "evening" ? "Tomorrow" : period === "afternoon" ? "Rest of today" : "Today’s schedule";
  const day = period === "evening" ? addDays(today, 1) : today;
  return (
    <section aria-labelledby="schedule-title" className={cn(DARK, "flex flex-col overflow-hidden lg:absolute lg:inset-0")}>
      <div className="flex items-start justify-between gap-3 p-6 pb-4">
        <div>
          <h2 id="schedule-title" className="font-heading text-xl font-semibold">{title}</h2>
          <p className="mt-0.5 text-sm text-white/65">{fmtDate(day, { weekday: "short", month: "short", day: "numeric" })} · {shown.length} event{shown.length === 1 ? "" : "s"}</p>
        </div>
        <span aria-hidden className="grid size-10 place-items-center rounded-xl bg-white/10"><CalendarHeart className="size-5" /></span>
      </div>
      <div tabIndex={0} aria-label={`${title}, scrollable list`} className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/40">
        {!cal.ok && <p role="alert" className="text-sm text-[#ffb59a]">Calendar: {cal.error}</p>}
        {cal.ok && !shown.length && <p className="text-sm text-white/65">Nothing on the calendar.</p>}
        <ol className="relative grid gap-2 before:absolute before:bottom-2 before:left-[4.6rem] before:top-2 before:w-px before:bg-white/10">
          {shown.map((e) => {
            const past = !e.allDay && new Date(e.end).getTime() < now;
            const live = !e.allDay && new Date(e.start).getTime() <= now && !past;
            return (
              <li key={e.id} className="relative grid grid-cols-[4rem_1fr] gap-5">
                <time dateTime={e.start} className={cn("pt-2.5 text-right text-xs font-medium tabular-nums", past ? "text-white/55" : "text-white/75")}>
                  {e.allDay ? "All day" : fmtTime(e.start)}
                </time>
                <span aria-hidden className={cn("absolute left-[4.6rem] top-[0.95rem] size-2 -translate-x-1/2 rounded-full bg-white/30", (live || e.interview) && "bg-brand ring-4 ring-brand/25")} />
                <div className={cn("min-w-0 rounded-2xl px-3.5 py-2.5", live ? "bg-brand text-neutral-950" : past ? "bg-white/[0.03] text-white/60" : e.interview ? "bg-white text-neutral-950" : "bg-white/[0.06]")}>
                  <p className={cn("text-sm font-medium leading-snug", past && "line-through decoration-white/40")}>
                    {e.link ? <a href={e.link} {...external} className="hover:underline">{e.title}</a> : e.title}
                  </p>
                  {(live || e.interview || e.location || e.meet) && (
                    <p className={cn("mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs", live ? "text-neutral-900" : e.interview && !past ? "text-neutral-600" : "text-white/75")}>
                      {live && <span className="font-semibold uppercase tracking-wide">Now</span>}
                      {e.interview && <Badge variant="brand">Interview</Badge>}
                      {e.location && <span>{e.location}</span>}
                      {e.meet && <a href={e.meet} {...external} className="inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline"><Video className="size-3.5" aria-hidden />Join call</a>}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      {cal.ok && <WeekStrip events={cal.data} today={today} />}
    </section>
  );
}

/** Next seven days with a dot per event, so the dark card shows the week at a glance. */
function WeekStrip({ events, today }: { events: CalEvent[]; today: string }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i));
  return (
    <div className="border-t border-white/10 px-6 py-4">
      <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-white/65">Next 7 days</h3>
      <ol className="grid grid-cols-7 gap-1.5">
        {days.map((d) => {
          const list = events.filter((e) => e.day === d);
          const interview = list.some((e) => e.interview);
          return (
            <li key={d} aria-label={`${fmtDate(d, { weekday: "long" })}: ${list.length} event${list.length === 1 ? "" : "s"}${interview ? ", including an interview" : ""}`}
              className={cn("grid justify-items-center gap-1 rounded-2xl py-2", d === today ? "bg-brand text-neutral-950" : "bg-white/[0.06]")}>
              <span aria-hidden className="text-[11px] font-medium opacity-75">{fmtDate(d, { weekday: "narrow" })}</span>
              <span aria-hidden className="font-heading text-base font-semibold tabular-nums">{fmtDate(d, { day: "numeric" })}</span>
              <span aria-hidden className="flex h-1.5 gap-0.5">
                {list.slice(0, 3).map((e) => <span key={e.id} className={cn("size-1.5 rounded-full", e.interview && d !== today ? "bg-brand" : "bg-current opacity-80")} />)}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export async function InboxCard() {
  const today = todayStr();
  const mail = await getInbox();
  const inbox = mail.ok ? needsAttention(mail.data) : [];
  return (
    <Card>
      <Head icon={Inbox} title="Needs your reply" desc="Unread, from people, last 3 days"
        action={<a href="https://mail.google.com/mail/u/0/#inbox" {...external} className={pill}>Gmail<ArrowUpRight className="size-3.5" aria-hidden /></a>} />
      <CardContent>
        {!mail.ok && <ErrorNote>Gmail: {mail.error}</ErrorNote>}
        {mail.ok && !inbox.length && <Empty>Inbox is clear.</Empty>}
        <ul className="divide-y">
          {inbox.slice(0, 6).map((m) => (
            <li key={m.id} className="py-3 first:pt-0">
              <a href={m.link} {...external} className="block font-medium leading-snug hover:underline">{m.subject}</a>
              <p className="text-sm text-muted-foreground">{m.fromName} · {relDay(todayStr(new Date(m.date)), today)}</p>
              {m.snippet && <p className="line-clamp-1 text-sm text-muted-foreground">{m.snippet}</p>}
            </li>
          ))}
        </ul>
        {inbox.length > 6 && <p className="mt-2 text-sm text-muted-foreground">+{inbox.length - 6} more in Gmail</p>}
      </CardContent>
    </Card>
  );
}

function TaskRows({ items, today }: { items: Task[]; today: string }) {
  return (
    <ul className="divide-y">
      {items.map((t) => (
        <li key={t.id} className="flex gap-3 py-2.5 first:pt-0">
          <TaskCheck id={t.id} title={`Complete: ${t.title}`} done={false} />
          <div className="min-w-0">
            <p className="font-medium leading-snug">{t.title}</p>
            <p className={`text-sm ${t.due && t.due < today ? "font-medium text-destructive" : "text-muted-foreground"}`}>
              {t.due ? relDay(t.due, today) : "No date"} · {t.category}{t.repeat !== "none" ? ` · repeats ${t.repeat}` : ""}
            </p>
          </div>
        </li>
      ))}
    </ul>
  );
}

export async function DueCard({ ownerId, period }: { ownerId: string; period: Period }) {
  const today = todayStr();
  const horizon = period === "evening" ? addDays(today, 1) : today;
  const open = (await getTasks(ownerId)).filter((t) => !t.done);
  const now = open.filter((t) => t.due && t.due <= horizon);
  const later = open.filter((t) => t.due && t.due > horizon && t.due <= addDays(today, 7));
  return (
    <Card>
      <Head icon={ListChecks} title={period === "evening" ? "Due by tomorrow" : "Due today"} action={<Link href="/tasks" className={pill}>All tasks</Link>} />
      <CardContent className="grid gap-4">
        {now.length ? <TaskRows items={now} today={today} /> : <Empty>Nothing due.</Empty>}
        {later.length > 0 && (
          <div>
            <h3 className="mb-2 text-sm font-semibold text-muted-foreground">Later this week</h3>
            <TaskRows items={later} today={today} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** Dot-matrix week: one column per day, one dot per application; today's column is orange. */
function DotWeek({ week, today, label }: { week: { day: string; count: number }[]; today: string; label: string }) {
  const rows = Math.max(5, ...week.map((d) => d.count));
  return (
    <figure>
      <div aria-hidden className="grid grid-cols-7 gap-2">
        {week.map((d) => {
          const isToday = d.day === today;
          return (
            <div key={d.day} className="flex flex-col items-center gap-2">
              <div className="flex flex-col-reverse gap-1.5">
                {Array.from({ length: rows }, (_, i) => (
                  <span key={i} className={cn("size-2.5 rounded-full bg-muted-foreground/15", i < d.count && (isToday ? "bg-brand" : "bg-foreground"))} />
                ))}
              </div>
              <span className={cn("text-xs text-muted-foreground", isToday && "font-semibold text-foreground")}>{fmtDate(d.day, { weekday: "narrow" })}</span>
            </div>
          );
        })}
      </div>
      <figcaption className="sr-only">{label}: {week.map((d) => `${fmtDate(d.day, { weekday: "long" })} ${d.count}`).join(", ")}</figcaption>
    </figure>
  );
}

export async function JobSearchCard({ ownerId }: { ownerId: string }) {
  const today = todayStr();
  const [apps, goal] = await Promise.all([getApplications(ownerId), getWeeklyGoal(ownerId)]);
  const s = jobStats(apps, today);
  const todays = apps.filter((a) => a.appliedOn === today);
  const pct = Math.min(100, Math.round((s.thisWeek / goal) * 100));
  return (
    <Card>
      <Head icon={Briefcase} title="Job search" desc="This week" action={<Link href="/jobs" className={pill}>Log one</Link>} />
      <CardContent className="grid gap-5">
        <div className="flex items-end justify-between gap-3">
          <p className="font-heading text-4xl font-semibold tabular-nums tracking-tight">{s.thisWeek}<span className="text-lg font-medium text-muted-foreground"> / {goal} applied</span></p>
          <span className="rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground">{s.responseRate}% response</span>
        </div>
        <div role="progressbar" aria-label={`${s.thisWeek} of ${goal} applications this week`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
        </div>
        <DotWeek week={s.week} today={today} label="Applications per day this week" />
        {todays.length > 0 && (
          <ul className="divide-y border-t">
            {todays.map((a) => (
              <li key={a.id} className="py-2">
                <p className="font-medium leading-snug">{a.role}</p>
                <p className="text-sm text-muted-foreground">{a.company}{a.prEligible ? " · PR-eligible" : ""}</p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export async function InterviewsCard() {
  const today = todayStr();
  const cal = await getUpcomingEvents();
  const interviews = cal.ok ? cal.data.filter((e) => e.interview) : [];
  return (
    <Card className="lg:col-span-2">
      <Head icon={CalendarHeart} title="Interviews coming up" desc="Next 14 days" />
      <CardContent>
        {!cal.ok && <ErrorNote>Calendar: {cal.error}</ErrorNote>}
        {cal.ok && !interviews.length && <Empty>No interviews on your calendar. Events that mention “interview”, “screening” or “recruiter” show here.</Empty>}
        <ul className="grid gap-2 sm:grid-cols-2">
          {interviews.slice(0, 6).map((e) => (
            <li key={e.id} className="flex items-center gap-3 rounded-2xl bg-muted/60 p-2.5">
              <span className="grid w-12 shrink-0 place-items-center rounded-xl bg-card py-1.5 leading-none shadow-sm">
                <span className="text-[11px] font-medium uppercase text-muted-foreground">{fmtDate(e.day, { month: "short" })}</span>
                <span className="font-heading text-lg font-semibold">{fmtDate(e.day, { day: "numeric" })}</span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium leading-snug">{e.title}</span>
                <span className="text-sm text-muted-foreground">{relDay(e.day, today)}{e.allDay ? "" : `, ${fmtTime(e.start)}`}</span>
              </span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export async function DatesOrDoneCard({ ownerId, period }: { ownerId: string; period: Period }) {
  const today = todayStr();
  if (period === "evening") {
    const done = (await getTasks(ownerId)).filter((t) => t.lastDone === today);
    return (
      <Card>
        <Head icon={CheckCheck} title="Done today" desc={`${done.length} task${done.length === 1 ? "" : "s"}`} />
        <CardContent>
          {done.length ? (
            <ul className="divide-y">{done.map((t) => <li key={t.id} className="flex items-center gap-2 py-2 first:pt-0"><Badge variant="secondary">Done</Badge>{t.title}</li>)}</ul>
          ) : <Empty>Nothing checked off yet today.</Empty>}
        </CardContent>
      </Card>
    );
  }
  const soon = (await getKeyDates(ownerId)).filter((k) => { const n = diffDays(today, k.date); return n >= 0 && n <= 240; });
  return (
    <Card>
      <Head icon={Hourglass} title="Key dates" action={<Link href="/tracking" className={pill}>Tracking</Link>} />
      <CardContent>
        {!soon.length && <Empty>No deadlines coming up. Add your PGWP expiry on the Tracking page.</Empty>}
        <ul className="divide-y">
          {soon.map((k) => {
            const n = diffDays(today, k.date);
            return (
              <li key={k.id} className="flex items-baseline justify-between gap-3 py-2.5 first:pt-0">
                <div><p className="font-medium">{k.label}</p><p className="text-sm text-muted-foreground">{fmtDate(k.date, { month: "short", day: "numeric", year: "numeric" })}</p></div>
                <span className={cn("shrink-0 rounded-full px-3 py-1 font-heading text-sm font-semibold tabular-nums", n <= 90 ? "bg-brand-ink text-white dark:bg-brand dark:text-brand-foreground" : "bg-muted")}>{n} days</span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
