import Link from "next/link";
import { ArrowUpRight, Video } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { TaskCheck } from "@/components/task-check";
import { ColumnChart } from "@/components/charts";
import { Empty, ErrorNote } from "@/components/page-shell";
import { getInbox, getUpcomingEvents, type CalEvent } from "@/lib/google";
import { needsAttention } from "@/lib/google-parse";
import { getApplications, getKeyDates, getTasks, getWeeklyGoal } from "@/lib/queries";
import { jobStats } from "@/lib/stats";
import { addDays, diffDays, fmtDate, fmtTime, relDay, todayStr, type Period } from "@/lib/time";
import type { Task } from "@prisma/client";

const external = { target: "_blank", rel: "noreferrer" } as const;

export function SectionSkeleton({ rows = 3, title }: { rows?: number; title: string }) {
  return (
    <Card aria-busy="true" aria-label={`Loading ${title}`}>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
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

export async function ScheduleCard({ period }: { period: Period }) {
  const today = todayStr();
  const cal = await getUpcomingEvents();
  const shown = cal.ok ? eventsFor(period, cal.data, today) : [];
  const now = Date.now();
  const title = period === "evening" ? "Tomorrow" : period === "afternoon" ? "Rest of today" : "Today’s schedule";
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
        <CardDescription>{shown.length} event{shown.length === 1 ? "" : "s"}</CardDescription>
      </CardHeader>
      <CardContent>
        {!cal.ok && <ErrorNote>Calendar: {cal.error}</ErrorNote>}
        {cal.ok && !shown.length && <Empty>Nothing on the calendar.</Empty>}
        <ol className="divide-y">
          {shown.map((e) => {
            const past = !e.allDay && new Date(e.end).getTime() < now;
            const live = !e.allDay && new Date(e.start).getTime() <= now && !past;
            return (
              <li key={e.id} className={`grid grid-cols-[4.75rem_1fr] gap-3 py-3 first:pt-0 ${past ? "text-muted-foreground line-through decoration-muted-foreground/50 [&_a]:text-muted-foreground" : ""}`}>
                <time dateTime={e.start} className={`font-heading font-semibold tabular-nums ${live ? "text-primary" : ""}`}>
                  {e.allDay ? "All day" : fmtTime(e.start)}
                </time>
                <div className="min-w-0">
                  <p className="font-medium leading-snug">
                    {e.link ? <a href={e.link} {...external} className="hover:underline">{e.title}</a> : e.title}
                    {e.interview && <Badge variant="destructive" className="ml-2 align-middle">Interview</Badge>}
                  </p>
                  {(e.location || e.meet) && (
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
                      {e.location && <span>{e.location}</span>}
                      {e.meet && <a href={e.meet} {...external} className="inline-flex items-center gap-1 text-primary hover:underline"><Video className="size-3.5" aria-hidden />Join call</a>}
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </CardContent>
    </Card>
  );
}

export async function InboxCard() {
  const today = todayStr();
  const mail = await getInbox();
  const inbox = mail.ok ? needsAttention(mail.data) : [];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Needs your reply</CardTitle>
        <CardDescription>Unread, from people, last 3 days</CardDescription>
        <CardAction>
          <a href="https://mail.google.com/mail/u/0/#inbox" {...external} className="inline-flex items-center gap-1 text-sm text-primary hover:underline">Gmail<ArrowUpRight className="size-3.5" aria-hidden /></a>
        </CardAction>
      </CardHeader>
      <CardContent>
        {!mail.ok && <ErrorNote>Gmail: {mail.error}</ErrorNote>}
        {mail.ok && !inbox.length && <Empty>Inbox is clear.</Empty>}
        <ul className="divide-y">
          {inbox.slice(0, 6).map((m) => (
            <li key={m.id} className="py-2.5 first:pt-0">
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
      <CardHeader>
        <CardTitle className="text-lg">{period === "evening" ? "Due by tomorrow" : "Due today"}</CardTitle>
        <CardAction><Link href="/tasks" className="text-sm text-primary hover:underline">All tasks</Link></CardAction>
      </CardHeader>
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

export async function JobSearchCard({ ownerId }: { ownerId: string }) {
  const today = todayStr();
  const [apps, goal] = await Promise.all([getApplications(ownerId), getWeeklyGoal(ownerId)]);
  const s = jobStats(apps, today);
  const todays = apps.filter((a) => a.appliedOn === today);
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Job search</CardTitle>
        <CardDescription>{s.thisWeek} of {goal} this week · {s.responseRate}% response rate</CardDescription>
        <CardAction><Link href="/jobs" className="text-sm text-primary hover:underline">Log one</Link></CardAction>
      </CardHeader>
      <CardContent>
        <Progress value={Math.min(100, (s.thisWeek / goal) * 100)} aria-label={`${s.thisWeek} of ${goal} applications this week`} />
        <ColumnChart
          label="Applications per day this week"
          data={s.week.map((d) => ({ label: fmtDate(d.day, { weekday: "narrow" }), count: d.count }))}
          highlight={s.week.findIndex((d) => d.day === today)}
        />
        {todays.length > 0 && (
          <ul className="mt-2 divide-y border-t">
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
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Interviews coming up</CardTitle>
        <CardDescription>Next 14 days</CardDescription>
      </CardHeader>
      <CardContent>
        {!cal.ok && <ErrorNote>Calendar: {cal.error}</ErrorNote>}
        {cal.ok && !interviews.length && <Empty>No interviews on your calendar. Events that mention “interview”, “screening” or “recruiter” show here.</Empty>}
        <ul className="divide-y">
          {interviews.slice(0, 5).map((e) => (
            <li key={e.id} className="flex items-baseline justify-between gap-3 py-2.5 first:pt-0">
              <span className="font-medium leading-snug">{e.title}</span>
              <span className="shrink-0 text-sm text-muted-foreground">{relDay(e.day, today)}{e.allDay ? "" : `, ${fmtTime(e.start)}`}</span>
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
        <CardHeader><CardTitle className="text-lg">Done today</CardTitle><CardDescription>{done.length} task{done.length === 1 ? "" : "s"}</CardDescription></CardHeader>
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
      <CardHeader>
        <CardTitle className="text-lg">Key dates</CardTitle>
        <CardAction><Link href="/tracking" className="text-sm text-primary hover:underline">Tracking</Link></CardAction>
      </CardHeader>
      <CardContent>
        {!soon.length && <Empty>No deadlines coming up. Add your PGWP expiry on the Tracking page.</Empty>}
        <ul className="divide-y">
          {soon.map((k) => {
            const n = diffDays(today, k.date);
            return (
              <li key={k.id} className="flex items-baseline justify-between gap-3 py-2.5 first:pt-0">
                <div><p className="font-medium">{k.label}</p><p className="text-sm text-muted-foreground">{fmtDate(k.date, { month: "short", day: "numeric", year: "numeric" })}</p></div>
                <span className={`shrink-0 font-heading text-lg font-semibold tabular-nums ${n <= 90 ? "text-destructive" : ""}`}>{n} days</span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
