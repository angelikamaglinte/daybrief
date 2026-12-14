import { ChevronDown, Flame, Plus } from "lucide-react";
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { CardHead as Head, pill } from "@/components/card-head";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { TextInput } from "@/components/form-controls";
import { HabitCheck } from "@/components/today/habit-check";
import { StreakManage } from "@/components/today/streak-manage";
import { TopicCheck } from "@/components/topics/topic-check";
import { getStreaks, type StreakRow } from "@/lib/habits";
import { addHabit } from "@/lib/hub-actions";
import { fmtDate } from "@/lib/time";
import { cn } from "@/lib/utils";

const AUTO: Record<string, string> = { applications: "Counts from Jobs", visits: "Counts when you open DayBrief" };

/** Five weeks, Monday to Sunday, one square per day. */
function History({ h }: { h: StreakRow }) {
  const days = h.history;
  const lead = (new Date(`${days[0].day}T12:00:00Z`).getUTCDay() + 6) % 7; // blanks before the first day
  const month = days.filter((d) => d.done).length;
  return (
    <div className="mt-2 grid max-w-[16rem] gap-1.5 rounded-lg bg-muted/50 p-3">
      <div aria-hidden className="grid grid-cols-7 gap-1 text-center text-[10px] text-muted-foreground">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i}>{d}</span>)}
      </div>
      <ol aria-label={`${h.name}, last 5 weeks`} className="grid grid-cols-7 gap-1">
        {Array.from({ length: lead }, (_, i) => <li key={`x${i}`} aria-hidden />)}
        {days.map((d, i) => (
          <li key={d.day} title={fmtDate(d.day, { weekday: "long", month: "short", day: "numeric" })}
            className={cn("aspect-square rounded-[3px] bg-muted-foreground/12", d.done && "bg-foreground", d.done && i === days.length - 1 && "bg-brand", i === days.length - 1 && "ring-2 ring-brand/40 ring-offset-1 ring-offset-card")}>
            <span className="sr-only">{fmtDate(d.day, { weekday: "short", month: "short", day: "numeric" })}: {d.done ? "done" : "not done"}</span>
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted-foreground tabular-nums">{month} of the last 35 days · best streak {h.best} · {h.total} days in all</p>
    </div>
  );
}

function Row({ h }: { h: StreakRow }) {
  const locked = h.kind !== "manual" ? "this one counts by itself" : h.fromTopicToday ? "done from a topic. Untick the topic to undo" : undefined;
  return (
    <li className="flex items-start gap-3 py-2">
      <span className="pt-0.5"><HabitCheck id={h.id} name={h.name} done={h.doneToday} locked={locked} /></span>
      <details className="group min-w-0 flex-1">
        <summary className="flex cursor-pointer list-none items-center gap-3 rounded-lg py-0.5 outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <div className="min-w-0 flex-1">
            <p className={cn("truncate text-[14px] font-medium leading-snug", h.doneToday && "text-muted-foreground")}>{h.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {AUTO[h.kind] ?? (h.nextTopic ? `Next: ${h.nextTopic.title}` : h.doneToday ? "Done today" : "Not yet today")}
            </p>
          </div>
          <span className={cn("flex shrink-0 items-center gap-1 font-heading text-[15px] font-semibold tabular-nums", !h.current && "text-muted-foreground")}>
            <Flame className={cn("size-4", h.current ? "text-brand" : "opacity-40")} aria-hidden />
            {h.current}
            <span className="sr-only"> day streak</span>
          </span>
          <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden />
          <span className="sr-only">History</span>
        </summary>
        {h.nextTopic && (
          <p className="mt-1 flex items-center gap-2 text-xs">
            <TopicCheck id={h.nextTopic.id} title={h.nextTopic.title} done={false} className="size-4" />
            Strike off “{h.nextTopic.title}”
          </p>
        )}
        <History h={h} />
      </details>
    </li>
  );
}

export async function HabitsCard({ ownerId }: { ownerId: string }) {
  const habits = await getStreaks(ownerId, { visit: true });
  const done = habits.filter((h) => h.doneToday).length;
  const pct = habits.length ? Math.round((done / habits.length) * 100) : 0;
  return (
    <Card>
      <Head title="Habits" desc={`${done} of ${habits.length} done today`}
        action={<div className="flex gap-1.5"><Link href="/topics" className={pill}>Topics</Link><StreakManage habits={habits} /></div>} />
      <CardContent className="grid gap-2">
        <div role="progressbar" aria-label={`${done} of ${habits.length} habits done today`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-brand transition-[width]" style={{ width: `${pct}%` }} />
        </div>
        <ul className="divide-y">{habits.map((h) => <Row key={h.id} h={h} />)}</ul>
        <ActionForm action={addHabit} className="flex gap-2 border-t pt-3">
          <label htmlFor="new-habit" className="sr-only">New habit</label>
          <TextInput id="new-habit" name="name" required placeholder="Add a habit, e.g. Read 20 minutes" className="flex-1" />
          <SubmitButton variant="outline"><Plus /> Add</SubmitButton>
        </ActionForm>
      </CardContent>
    </Card>
  );
}
