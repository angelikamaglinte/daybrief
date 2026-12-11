import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Flame, Trash2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ActionButton } from "@/components/action-button";
import { Choice, TextArea } from "@/components/form-controls";
import { Field } from "@/components/field";
import { Empty, PageShell } from "@/components/page-shell";
import { TopicCheck } from "@/components/topics/topic-check";
import { addTopics, deleteTopic } from "@/lib/hub-actions";
import { getStreaks } from "@/lib/habits";
import { db } from "@/lib/db";
import { fmtDate, relDay, todayStr } from "@/lib/time";
import { getViewer } from "@/lib/viewer";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Topics" };
export const dynamic = "force-dynamic";

export default async function Topics() {
  const viewer = await getViewer();
  if (!viewer) redirect("/signin");
  const today = todayStr();
  const [streaks, topics] = await Promise.all([
    getStreaks(viewer.ownerId),
    db.topic.findMany({ where: { ownerId: viewer.ownerId }, orderBy: { createdAt: "asc" } }),
  ]);
  const tags = streaks.filter((s) => s.kind === "manual");

  return (
    <PageShell title="Topics" description="What you want to study, tagged with a streak. Strike a topic through and that streak counts as done for today.">
      {tags.length ? (
        <Card className="mb-3">
          <CardContent>
            <ActionForm action={addTopics} className="grid gap-3 md:grid-cols-[1fr_14rem_auto] md:items-end">
              <Field label="Topics (one per line, or paste a list)" htmlFor="topic-titles">
                <TextArea id="topic-titles" name="titles" required rows={2} className="min-h-9 md:min-h-8" placeholder={"e.g. Binary search\nSliding window"} />
              </Field>
              <Field label="Streak" htmlFor="topic-habit"><Choice id="topic-habit" name="habitId" options={tags.map((t) => [t.id, t.name] as const)} /></Field>
              <SubmitButton>Add</SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>
      ) : (
        <Empty>Topics are tagged with a streak you tick yourself. Add one from Edit on the Streaks card on <Link href="/" className="underline">Today</Link>.</Empty>
      )}

      <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
        {tags.map((h) => {
          const mine = topics.filter((t) => t.habitId === h.id);
          // Open topics, with today's struck-through ones still showing so you see what you did.
          const list = mine.filter((t) => !t.doneOn || t.doneOn === today);
          const earlier = mine.filter((t) => t.doneOn && t.doneOn !== today).sort((a, b) => b.doneOn!.localeCompare(a.doneOn!));
          const left = mine.filter((t) => !t.doneOn).length;
          return (
            <Card key={h.id} aria-labelledby={`tag-${h.id}`}>
              <div className="flex min-h-7 items-center gap-2 px-(--card-spacing)">
                <h2 id={`tag-${h.id}`} className="font-heading flex-1 text-sm font-semibold">{h.name} <span className="ml-1 font-normal text-muted-foreground">{left} to go</span></h2>
                <span className={cn("flex items-center gap-1 text-[13px] font-semibold tabular-nums", !h.current && "text-muted-foreground")}>
                  <Flame className={cn("size-4", h.current ? "text-brand" : "opacity-40")} aria-hidden />
                  <span><span className="sr-only">Streak: </span>{h.current} day{h.current === 1 ? "" : "s"}</span>
                </span>
              </div>
              <CardContent className="grid gap-2">
                {!list.length && <Empty>{mine.length ? "All done. Add the next topics above." : "No topics yet."}</Empty>}
                <ul className="grid">
                  {list.map((t) => (
                    <li key={t.id} className="group flex min-w-0 items-center gap-3 rounded-md py-1.5">
                      <TopicCheck id={t.id} title={t.title} done={!!t.doneOn} />
                      <span className={cn("min-w-0 flex-1 text-[13.5px] leading-snug", t.doneOn && "text-muted-foreground line-through decoration-brand decoration-2")}>{t.title}</span>
                      <ActionButton action={deleteTopic.bind(null, t.id)} variant="ghost" size="icon" quiet aria-label={`Delete ${t.title}`}
                        className="size-8 opacity-60 hover:opacity-100 focus-visible:opacity-100"><Trash2 className="size-3.5" /></ActionButton>
                    </li>
                  ))}
                </ul>
                {earlier.length > 0 && (
                  <details className="border-t pt-2">
                    <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">{earlier.length} done before today</summary>
                    <ul className="mt-1 grid">
                      {earlier.map((t) => (
                        <li key={t.id} className="flex min-w-0 items-center gap-3 py-1.5">
                          <TopicCheck id={t.id} title={t.title} done />
                          <span className="min-w-0 flex-1 text-[13px] text-muted-foreground line-through">{t.title}</span>
                          <time dateTime={t.doneOn!} title={fmtDate(t.doneOn!, { month: "long", day: "numeric", year: "numeric" })} className="shrink-0 text-xs text-muted-foreground">{relDay(t.doneOn!, today)}</time>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </PageShell>
  );
}
