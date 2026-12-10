import Link from "next/link";
import type { RoutineRun } from "@prisma/client";
import { Card, CardContent } from "@/components/ui/card";
import { ActionButton } from "@/components/action-button";
import { CardHead, pill } from "@/components/card-head";
import { addTaskFromRun } from "@/lib/routine-actions";
import type { ReviewData } from "@/lib/routines/admin-review";
import type { CheckinData } from "@/lib/routines/checkin";
import { fmtDate, fmtTime } from "@/lib/time";
import { cn } from "@/lib/utils";

const short = (s: string) => fmtDate(s, { month: "short", day: "numeric" });

function AddTask({ runId, itemKey, title, open }: { runId: string; itemKey: string; title: string; open: Set<string> }) {
  if (open.has(title)) return <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200">In tasks</span>;
  return (
    <ActionButton action={addTaskFromRun.bind(null, runId, itemKey)} variant="outline" size="sm" className="h-7 shrink-0">
      Add task<span className="sr-only">: {title}</span>
    </ActionButton>
  );
}

function Item({ title, detail, children, link }: { title: string; detail: string; children: React.ReactNode; link?: string }) {
  return (
    <li className="flex items-start gap-3 border-t py-2 first:border-t-0 first:pt-0">
      <div className="min-w-0 flex-1">
        <div className="text-[13.5px] font-medium">{link ? <a href={link} target="_blank" rel="noopener noreferrer" className="hover:underline">{title}</a> : title}</div>
        <div className="text-xs text-muted-foreground">{detail}</div>
      </div>
      {children}
    </li>
  );
}

export function WeeklyReviewCard({ run, openTasks, className }: { run: RoutineRun; openTasks: Set<string>; className?: string }) {
  const d = JSON.parse(run.data ?? "{}") as ReviewData;
  const max = Math.max(1, ...d.categories.map((c) => c.count));
  return (
    <Card className={className}>
      <CardHead
        title={d.mode === "monday" ? "Start of week" : "Weekly admin review"}
        desc={`${short(d.from)}–${short(d.to)}, ${d.total} emails`}
        action={<a href="https://mail.google.com/mail/u/0/#inbox" target="_blank" rel="noopener noreferrer" className={pill}>Gmail<span className="sr-only"> (opens in a new tab)</span></a>}
      />
      <CardContent className="grid gap-4">
        <dl className="grid gap-1.5">
          {d.categories.map((c) => (
            <div key={c.name} className="grid grid-cols-[minmax(0,10rem)_1fr_2rem] items-center gap-3 text-[13px]">
              <dt>{c.name}</dt>
              <dd aria-hidden className="h-2 rounded-full bg-muted"><span className={cn("block h-full rounded-full", c.name === "Newsletters & promos" || c.name === "Updates & notifications" ? "bg-muted-foreground/30" : "bg-brand")} style={{ width: `${(c.count / max) * 100}%` }} /></dd>
              <dd className="text-right text-xs tabular-nums text-muted-foreground">{c.count}</dd>
            </div>
          ))}
        </dl>
        <div>
          <h3 className="mb-2 text-[13px] font-semibold">Still waiting on you <span className="font-normal text-muted-foreground">· {d.waiting.length}</span></h3>
          {d.waiting.length ? (
            <ul>{d.waiting.map((w) => <Item key={w.key} title={w.title} detail={w.detail} link={w.link}><AddTask runId={run.id} itemKey={w.key} title={w.title} open={openTasks} /></Item>)}</ul>
          ) : <p className="text-[13px] text-muted-foreground">Nothing is waiting on a reply from you.</p>}
        </div>
        {d.week && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <h3 className="mb-2 text-[13px] font-semibold">Due this week</h3>
              {d.week.tasks.length ? <ul className="grid gap-1 text-[13px]">{d.week.tasks.map((t, i) => <li key={i}>{t.title}{t.due && <span className="text-muted-foreground">, {short(t.due)}</span>}</li>)}</ul> : <p className="text-[13px] text-muted-foreground">No tasks due.</p>}
            </div>
            <div>
              <h3 className="mb-2 text-[13px] font-semibold">On your calendar</h3>
              {d.week.events.length ? <ul className="grid gap-1 text-[13px]">{d.week.events.slice(0, 8).map((e, i) => <li key={i}>{e.title}<span className="text-muted-foreground">, {e.start.length > 10 ? `${fmtDate(e.start.slice(0, 10), { weekday: "short" })} ${fmtTime(e.start)}` : fmtDate(e.start, { weekday: "short" })}</span></li>)}</ul> : <p className="text-[13px] text-muted-foreground">Nothing scheduled.</p>}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function CheckinCard({ run, openTasks, className }: { run: RoutineRun; openTasks: Set<string>; className?: string }) {
  const d = JSON.parse(run.data ?? "{}") as CheckinData;
  const pct = Math.min(100, Math.round((d.count / Math.max(1, d.goal)) * 100));
  return (
    <Card className={className}>
      <CardHead title="Sunday career check-in" desc={`Week of ${short(d.week.start)}`} action={<Link href="/jobs" className={pill}>Jobs</Link>} />
      <CardContent className="grid gap-4">
        <div>
          <p className="text-[28px] font-semibold leading-none tracking-tight tabular-nums">{d.count} <span className="text-sm font-normal tracking-normal text-muted-foreground">of {d.goal} applications{d.lastWeek ? `, ${d.lastWeek} the week before` : ""}</span></p>
          <div className="mt-3 h-1.5 rounded-full bg-muted" role="progressbar" aria-label="Weekly goal" aria-valuenow={d.count} aria-valuemin={0} aria-valuemax={d.goal}>
            <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
          </div>
          <ol className="mt-3 grid grid-cols-7 text-center text-[11px] text-muted-foreground">
            {d.perDay.map((p) => <li key={p.day}><span className="block text-[13px] font-medium text-foreground tabular-nums">{p.count}</span>{fmtDate(p.day, { weekday: "short" })}</li>)}
          </ol>
        </div>
        <div>
          <h3 className="mb-2 text-[13px] font-semibold">Follow-ups due <span className="font-normal text-muted-foreground">· {d.followUps.length}</span></h3>
          {d.followUps.length ? (
            <ul>{d.followUps.map((f) => <Item key={f.key} title={f.title} detail={f.detail}><AddTask runId={run.id} itemKey={f.key} title={f.title} open={openTasks} /></Item>)}</ul>
          ) : <p className="text-[13px] text-muted-foreground">No follow-ups due.</p>}
        </div>
        <div className="rounded-lg bg-accent/60 p-3 ring-1 ring-brand/15">
          <h3 className="mb-2 text-[13px] font-semibold">Priorities for next week <span className="font-normal text-muted-foreground">{d.priorityBy === "ai" ? "· written by AI from your week" : ""}</span></h3>
          <ol className="list-decimal space-y-1 pl-5 text-[13.5px]">{d.priorities.map((p, i) => <li key={i}>{p}</li>)}</ol>
        </div>
      </CardContent>
    </Card>
  );
}
