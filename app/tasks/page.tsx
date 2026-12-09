import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ActionButton } from "@/components/action-button";
import { Choice, TextInput } from "@/components/form-controls";
import { Field } from "@/components/field";
import { Empty, PageShell } from "@/components/page-shell";
import { TaskCheck } from "@/components/task-check";
import { TaskEdit } from "@/components/tasks/task-edit";
import { REPEAT_OPTIONS } from "@/components/tasks/options";
import { addStarterReminders, addTask, deleteTask } from "@/lib/actions";
import { getTasks } from "@/lib/queries";
import { CATEGORIES } from "@/lib/validation";
import { relDay, todayStr } from "@/lib/time";
import { getViewer } from "@/lib/viewer";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Tasks" };
export const dynamic = "force-dynamic";

export default async function Tasks({ searchParams }: { searchParams: Promise<{ c?: string; show?: string }> }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/signin");
  const { c, show } = await searchParams;
  const today = todayStr();
  const all = await getTasks(viewer.ownerId);
  const showDone = show === "done";
  const filtered = all.filter((t) => (!c || t.category === c) && t.done === showDone);
  const groups = [
    { label: "Overdue", tone: "text-destructive", items: filtered.filter((t) => !t.done && t.due && t.due < today) },
    { label: "Today", items: filtered.filter((t) => !t.done && t.due === today) },
    { label: "Upcoming", items: filtered.filter((t) => !t.done && t.due && t.due > today) },
    { label: "No date", items: filtered.filter((t) => !t.done && !t.due) },
    { label: "Completed", items: filtered.filter((t) => t.done) },
  ].filter((g) => g.items.length);
  const chips = [{ label: "All open", href: "/tasks", on: !c && !showDone }, ...CATEGORIES.map((x) => ({ label: x, href: `/tasks?c=${encodeURIComponent(x)}`, on: c === x })), { label: "Completed", href: "/tasks?show=done", on: showDone }];

  return (
    <PageShell title="Tasks" description="Reminders, invoices, timesheets and to-dos. Ticking a repeating task moves it to its next date.">
      <Card>
        <CardContent>
          <ActionForm action={addTask} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_10rem_10rem_11rem_auto] lg:items-end">
            <Field label="What needs doing" htmlFor="t-title" className="sm:col-span-2 lg:col-span-1"><TextInput id="t-title" name="title" required placeholder="e.g. Send invoice to Northwind for November" /></Field>
            <Field label="Category" htmlFor="t-cat"><Choice id="t-cat" name="category" options={CATEGORIES} /></Field>
            <Field label="Due" htmlFor="t-due"><TextInput id="t-due" type="date" name="due" defaultValue={today} /></Field>
            <Field label="Repeat" htmlFor="t-rep"><Choice id="t-rep" name="repeat" options={REPEAT_OPTIONS} /></Field>
            <SubmitButton className="sm:col-span-2 lg:col-span-1">Add task</SubmitButton>
          </ActionForm>
        </CardContent>
      </Card>

      {!all.some((t) => t.repeat !== "none") && (
        <Card className="mt-4 border-primary/20 bg-accent/60">
          <CardHeader>
            <CardTitle>Set up your contractor reminders</CardTitle>
            <CardDescription>Adds “Submit weekly timesheet on QuickBooks” every Friday and a monthly invoice reminder for each client.</CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={addStarterReminders} className="grid gap-3 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
              <Field label="Clients or projects (comma-separated)" htmlFor="s-proj"><TextInput id="s-proj" name="projects" placeholder="Northwind, Contoso" /></Field>
              <Field label="Invoice day of the month" htmlFor="s-day"><TextInput id="s-day" type="number" name="invoiceDay" min={1} max={28} defaultValue={1} /></Field>
              <SubmitButton>Add reminders</SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>
      )}

      <nav aria-label="Filter tasks" className="my-5 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {chips.map((x) => (
          <Link key={x.label} href={x.href} aria-current={x.on ? "page" : undefined}
            className={cn("inline-flex h-10 shrink-0 items-center rounded-full border px-4 text-sm font-medium transition-colors hover:bg-accent", x.on && "border-primary bg-primary text-primary-foreground hover:bg-primary/90")}>
            {x.label}
          </Link>
        ))}
      </nav>

      {!groups.length && <Empty>Nothing here. Add a task above.</Empty>}
      <div className="grid gap-4">
        {groups.map((g) => (
          <Card key={g.label}>
            <CardHeader><CardTitle className={cn("text-lg", g.tone)}>{g.label} <span className="ml-1 text-sm font-normal text-muted-foreground">{g.items.length}</span></CardTitle></CardHeader>
            <CardContent>
              <ul className="divide-y">
                {g.items.map((t) => (
                  <li key={t.id} className="flex items-start gap-3 py-2.5 first:pt-0">
                    <TaskCheck id={t.id} title={t.done ? `Reopen: ${t.title}` : `Complete: ${t.title}`} done={t.done} />
                    <div className="min-w-0 flex-1">
                      <p className={cn("font-medium leading-snug", t.done && "text-muted-foreground line-through")}>{t.title}</p>
                      <p className={cn("flex flex-wrap items-center gap-x-2 text-sm", !t.done && t.due && t.due < today ? "font-medium text-destructive" : "text-muted-foreground")}>
                        <span>{t.due ? relDay(t.due, today) : "No date"}</span>
                        <Badge variant="secondary">{t.category}</Badge>
                        {t.repeat !== "none" && <span>repeats {t.repeat}</span>}
                        {t.lastDone && <span>· last done {relDay(t.lastDone, today).toLowerCase()}</span>}
                      </p>
                      {t.notes && <p className="text-sm text-muted-foreground">{t.notes}</p>}
                    </div>
                    <TaskEdit task={t} />
                    <ActionButton action={deleteTask.bind(null, t.id)} variant="ghost" size="icon-lg" aria-label={`Delete ${t.title}`}>
                      <Trash2 className="size-4" />
                    </ActionButton>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </PageShell>
  );
}
