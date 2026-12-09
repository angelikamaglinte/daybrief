import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ActionButton } from "@/components/action-button";
import { CheckField, Choice, TextInput } from "@/components/form-controls";
import { Field } from "@/components/field";
import { Empty, PageShell } from "@/components/page-shell";
import { addKeyDate, addWork, deleteKeyDate, deleteWork } from "@/lib/actions";
import { db } from "@/lib/db";
import { getKeyDates } from "@/lib/queries";
import { CEC_TARGET, cecHours } from "@/lib/stats";
import { diffDays, fmtDate, todayStr } from "@/lib/time";
import { getViewer } from "@/lib/viewer";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Tracking" };
export const dynamic = "force-dynamic";

const SUGGESTED = ["PGWP expiry", "Passport expiry", "Language test results expire", "Express Entry profile expires", "Health insurance renewal", "Lease renewal", "GST/HST filing", "Income tax instalment"];

export default async function Tracking() {
  const viewer = await getViewer();
  if (!viewer) redirect("/signin");
  const today = todayStr();
  const [dates, work] = await Promise.all([
    getKeyDates(viewer.ownerId),
    db.workPeriod.findMany({ where: { ownerId: viewer.ownerId }, orderBy: { start: "desc" } }),
  ]);
  const cec = cecHours(work, today);
  const pgwp = dates.find((d) => /pgwp/i.test(d.label));
  const pgwpDays = pgwp ? diffDays(today, pgwp.date) : null;

  return (
    <PageShell
      title={pgwpDays !== null && pgwpDays >= 0 ? `${pgwpDays} days left on your PGWP` : "Deadlines and PR hours"}
      description="Countdowns for the dates that matter, and your progress toward the 1,560 hours the Canadian Experience Class needs."
    >
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-lg">Key dates</CardTitle></CardHeader>
          <CardContent className="grid gap-4">
            {!dates.length && <Empty>Start with your PGWP expiry date. The rest of your PR timeline works back from it.</Empty>}
            <ul className="divide-y">
              {dates.map((d) => {
                const n = diffDays(today, d.date);
                return (
                  <li key={d.id} className="flex items-center gap-3 py-2.5 first:pt-0">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{d.label}</p>
                      <p className="text-sm text-muted-foreground">{fmtDate(d.date, { month: "long", day: "numeric", year: "numeric" })}</p>
                    </div>
                    <span className={cn("shrink-0 font-heading text-lg font-semibold tabular-nums", n < 0 ? "text-muted-foreground" : n <= 90 && "text-destructive")}>{n < 0 ? "Passed" : `${n} days`}</span>
                    <ActionButton action={deleteKeyDate.bind(null, d.id)} variant="ghost" size="icon-lg" aria-label={`Delete ${d.label}`}><Trash2 className="size-4" /></ActionButton>
                  </li>
                );
              })}
            </ul>
            <ActionForm action={addKeyDate} className="grid gap-3 border-t pt-4 sm:grid-cols-[1fr_11rem_auto] sm:items-end">
              <Field label="What" htmlFor="k-label"><TextInput id="k-label" name="label" list="k-suggested" required /></Field>
              <datalist id="k-suggested">{SUGGESTED.map((s) => <option key={s} value={s} />)}</datalist>
              <Field label="Date" htmlFor="k-date"><TextInput id="k-date" type="date" name="date" required /></Field>
              <SubmitButton variant="outline">Add date</SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>

        <Card className="border-primary/20 bg-accent/60">
          <CardHeader>
            <CardTitle className="text-lg">Canadian Experience Class hours</CardTitle>
            <CardDescription>{cec.pct}% of the way there</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <p className="font-heading text-4xl font-semibold tabular-nums">
              {cec.total.toLocaleString()}<span className="text-lg font-medium text-muted-foreground"> / {CEC_TARGET.toLocaleString()} hours</span>
            </p>
            <Progress value={cec.pct} aria-label={`${cec.total} of ${CEC_TARGET} qualifying hours`} />
            <p>
              {cec.remaining === 0
                ? "You have enough qualifying hours."
                : cec.eta
                  ? `At your current pace you reach 1,560 hours around ${fmtDate(cec.eta, { month: "long", day: "numeric", year: "numeric" })}.`
                  : "Add your current job to see when you'll reach 1,560 hours."}
            </p>
            <p className="text-sm text-muted-foreground">
              Counts paid TEER 0–3 work in Canada in the last 3 years, up to 30 hours a week. Self-employment (including independent contracting) and work done while a full-time student don’t count. Confirm on canada.ca.
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-lg">Work history</CardTitle></CardHeader>
          <CardContent className="grid gap-4">
            {cec.rows.length > 0 && (
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Employer</TableHead><TableHead>Role</TableHead><TableHead>TEER</TableHead><TableHead>Dates</TableHead><TableHead className="text-right">Hrs/wk</TableHead><TableHead>Counts</TableHead><TableHead><span className="sr-only">Actions</span></TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {cec.rows.map((w) => (
                    <TableRow key={w.id}>
                      <TableCell className="font-medium">{w.employer}</TableCell>
                      <TableCell>{w.role}</TableCell>
                      <TableCell>{w.teer}</TableCell>
                      <TableCell className="whitespace-nowrap">{fmtDate(w.start, { month: "short", year: "numeric" })} – {w.end ? fmtDate(w.end, { month: "short", year: "numeric" }) : "now"}</TableCell>
                      <TableCell className="text-right tabular-nums">{w.hoursPerWeek}</TableCell>
                      <TableCell>{w.qualifies ? <Badge>{w.hours.toLocaleString()} h</Badge> : <span className="text-sm text-muted-foreground">{w.selfEmployed ? "Self-employed" : w.student ? "While studying" : "TEER 4–5"}</span>}</TableCell>
                      <TableCell><ActionButton action={deleteWork.bind(null, w.id)} variant="ghost" size="icon-lg" aria-label={`Delete ${w.employer}`}><Trash2 className="size-4" /></ActionButton></TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <ActionForm action={addWork} className="grid gap-3 border-t pt-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
              <Field label="Employer" htmlFor="w-emp"><TextInput id="w-emp" name="employer" required /></Field>
              <Field label="Role" htmlFor="w-role"><TextInput id="w-role" name="role" /></Field>
              <Field label="TEER" htmlFor="w-teer"><Choice id="w-teer" name="teer" options={["0", "1", "2", "3", "4", "5"]} defaultValue="1" /></Field>
              <Field label="Hours per week" htmlFor="w-hrs"><TextInput id="w-hrs" type="number" name="hoursPerWeek" step="0.5" min={1} max={80} defaultValue={40} /></Field>
              <Field label="Start" htmlFor="w-start"><TextInput id="w-start" type="date" name="start" required /></Field>
              <Field label="End (leave blank if current)" htmlFor="w-end"><TextInput id="w-end" type="date" name="end" /></Field>
              <CheckField id="w-self" name="selfEmployed" label="Self-employed or contractor" />
              <CheckField id="w-student" name="student" label="While a full-time student" />
              <SubmitButton variant="outline" className="lg:col-start-4">Add work period</SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
