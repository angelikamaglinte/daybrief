import { Check, Flame } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { CardHead as Head } from "@/components/card-head";
import { ActionButton } from "@/components/action-button";
import Link from "next/link";
import { StreakManage } from "@/components/today/streak-manage";
import { TopicCheck } from "@/components/topics/topic-check";
import { pill } from "@/components/card-head";
import { getStreaks, type StreakRow } from "@/lib/habits";
import { toggleHabitToday } from "@/lib/hub-actions";
import { fmtDate } from "@/lib/time";
import { cn } from "@/lib/utils";

const AUTO: Record<string, string> = { applications: "From Jobs", visits: "Automatic" };

function Row({ h }: { h: StreakRow }) {
  const days = `${h.current} day${h.current === 1 ? "" : "s"}`;
  return (
    <li className="flex items-center gap-3 py-2 first:pt-0 last:pb-0">
      {h.kind === "manual" ? (
        <ActionButton action={toggleHabitToday.bind(null, h.id)} quiet variant="outline" size="icon"
          aria-pressed={h.doneToday} aria-label={`${h.name}: ${h.fromTopicToday ? "done today from a topic" : h.doneToday ? "done today, press to untick" : "mark done today"}`}
          className={cn("size-8 shrink-0 rounded-full", h.doneToday && "border-brand bg-brand text-neutral-950 hover:bg-brand/90")}>
          <Check className={cn("size-4", !h.doneToday && "opacity-30")} />
        </ActionButton>
      ) : (
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-full border", h.doneToday && "border-brand bg-brand text-neutral-950")}
          role="img" aria-label={h.doneToday ? `${h.name}: done today` : `${h.name}: not yet today`}>
          <Check className={cn("size-4", !h.doneToday && "opacity-30")} aria-hidden />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2 text-[13.5px] font-medium leading-snug">
          <span className="truncate">{h.name}</span>
          {AUTO[h.kind] && <span className="shrink-0 text-[11px] font-normal text-muted-foreground">{AUTO[h.kind]}</span>}
        </p>
        {h.nextTopic && (
          <p className="mt-1 flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
            <TopicCheck id={h.nextTopic.id} title={h.nextTopic.title} done={false} className="size-4" />
            <span className="truncate">Next: {h.nextTopic.title}</span>
          </p>
        )}
        <ol aria-label="Last 7 days" className="mt-1.5 flex gap-1">
          {h.week.map((d) => (
            <li key={d.day} title={fmtDate(d.day, { weekday: "long", month: "short", day: "numeric" })}
              className={cn("h-1.5 w-4 rounded-full bg-muted-foreground/15", d.done && "bg-foreground", d.done && d === h.week.at(-1) && "bg-brand")}>
              <span className="sr-only">{fmtDate(d.day, { weekday: "long" })}: {d.done ? "done" : "not done"}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="shrink-0 text-right">
        <p className={cn("flex items-center justify-end gap-1 font-heading text-[15px] font-semibold tabular-nums", !h.current && "text-muted-foreground")}>
          <Flame className={cn("size-4", h.current ? "text-brand" : "opacity-40")} aria-hidden />
          <span><span className="sr-only">Streak: </span>{days}</span>
        </p>
        <p className="text-[11px] text-muted-foreground tabular-nums">Best {h.best}</p>
      </div>
    </li>
  );
}

export async function StreaksCard({ ownerId }: { ownerId: string }) {
  const streaks = await getStreaks(ownerId, { visit: true });
  const doneToday = streaks.filter((s) => s.doneToday).length;
  return (
    <Card>
      <Head icon={Flame} title="Streaks" desc={`${doneToday} of ${streaks.length} done today`} action={<div className="flex gap-1.5"><Link href="/topics" className={pill}>Topics</Link><StreakManage habits={streaks} /></div>} />
      <CardContent>
        {streaks.length ? <ul className="divide-y">{streaks.map((h) => <Row key={h.id} h={h} />)}</ul>
          : <p className="text-sm text-muted-foreground">No streaks. Press Edit to add one.</p>}
      </CardContent>
    </Card>
  );
}
