import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Mail, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ActionButton } from "@/components/action-button";
import { CheckField, Choice, TextInput } from "@/components/form-controls";
import { Field } from "@/components/field";
import { Empty, ErrorNote, PageShell } from "@/components/page-shell";
import { ColumnChart, RowChart } from "@/components/charts";
import { StatusSelect } from "@/components/jobs/status-select";
import { addApplication, deleteApplication, dismissGmailSuggestion, setWeeklyGoal } from "@/lib/actions";
import { getSetting } from "@/lib/db";
import { getApplicationMails } from "@/lib/google";
import { guessApplication } from "@/lib/google-parse";
import { getApplications, getWeeklyGoal } from "@/lib/queries";
import { jobStats, SOURCES, STATUSES } from "@/lib/stats";
import { fmtDate, relDay, todayStr } from "@/lib/time";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Jobs" };
export const dynamic = "force-dynamic";

export default async function Jobs({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; all?: string }> }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/signin");
  const { q = "", status = "any", all } = await searchParams;
  const PAGE = 15;
  const today = todayStr();
  const [apps, goal, dismissed, gm] = await Promise.all([
    getApplications(viewer.ownerId),
    getWeeklyGoal(viewer.ownerId),
    getSetting(viewer.ownerId, "dismissedGmail", ""),
    getApplicationMails(),
  ]);
  const s = jobStats(apps, today);
  const logged = new Set(apps.map((a) => a.gmailId).filter(Boolean));
  const hidden = new Set(dismissed.split(","));
  const suggestions = gm.ok ? gm.data.filter((m) => !logged.has(m.id) && !hidden.has(m.id)) : [];
  const needle = q.toLowerCase().trim();
  const rows = apps.filter((a) => (status === "any" || a.status === status) && (!needle || `${a.company} ${a.role} ${a.notes ?? ""}`.toLowerCase().includes(needle)));

  return (
    <PageShell
      title={s.thisWeek >= goal ? "Weekly goal reached" : `${s.thisWeek} of ${goal} applications this week`}
      description={`${s.today} today · ${s.last30} in the last 30 days · ${s.total} in total · ${s.responseRate}% got a response`}
    >
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle className="text-lg">Log an application</CardTitle></CardHeader>
          <CardContent>
            <ActionForm action={addApplication} className="grid gap-3 sm:grid-cols-2">
              <Field label="Company" htmlFor="a-company"><TextInput id="a-company" name="company" required autoComplete="organization" /></Field>
              <Field label="Role" htmlFor="a-role"><TextInput id="a-role" name="role" required /></Field>
              <Field label="Applied on" htmlFor="a-date"><TextInput id="a-date" type="date" name="appliedOn" defaultValue={today} required /></Field>
              <Field label="Source" htmlFor="a-source"><Choice id="a-source" name="source" options={SOURCES} /></Field>
              <Field label="NOC code (optional)" htmlFor="a-noc"><TextInput id="a-noc" name="noc" inputMode="numeric" pattern="\d{5}" placeholder="21232" /></Field>
              <Field label="Job link (optional)" htmlFor="a-link"><TextInput id="a-link" name="link" type="url" placeholder="https://" /></Field>
              <input type="hidden" name="status" value="Applied" />
              <CheckField id="a-pr" name="prEligible" label="Counts toward PR (TEER 0–3)" />
              <SubmitButton>Log application</SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">This week</CardTitle>
            <CardDescription>{Math.max(0, goal - s.thisWeek)} to go</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <Progress value={Math.min(100, (s.thisWeek / goal) * 100)} aria-label={`${s.thisWeek} of ${goal} this week`} />
            <ColumnChart label="Applications per day this week" data={s.week.map((d) => ({ label: fmtDate(d.day, { weekday: "short" }), count: d.count }))} highlight={s.week.findIndex((d) => d.day === today)} />
            <ActionForm action={setWeeklyGoal} reset={false} className="flex items-end gap-2">
              <Field label="Weekly goal" htmlFor="goal" className="w-28"><TextInput id="goal" type="number" name="goal" min={1} max={200} defaultValue={goal} /></Field>
              <SubmitButton variant="outline">Set goal</SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>

        {!gm.ok && <div className="lg:col-span-3"><ErrorNote>Gmail: {gm.error}</ErrorNote></div>}
        {suggestions.length > 0 && (
          <Card className="border-primary/20 bg-accent/60 lg:col-span-3">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg"><Mail className="size-5 text-brand-ink" aria-hidden />Spotted in Gmail</CardTitle>
              <CardDescription>Application confirmations from the last 14 days that aren’t logged yet. Check the details, then log them.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="divide-y divide-primary/10">
                {suggestions.slice(0, 6).map((m) => {
                  const g = guessApplication(m);
                  return (
                    <li key={m.id} className="grid gap-2 py-3 first:pt-0">
                      <p className="text-sm text-muted-foreground">
                        {m.fromName} · {relDay(todayStr(new Date(m.date)), today)} · <a href={m.link} target="_blank" rel="noreferrer" className="font-medium text-brand-ink underline-offset-2 hover:underline">{m.subject}</a>
                      </p>
                      <div className="flex flex-wrap items-end gap-2">
                        <ActionForm action={addApplication} className="grid flex-1 gap-2 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
                          <input type="hidden" name="gmailId" value={m.id} />
                          <input type="hidden" name="appliedOn" value={todayStr(new Date(m.date))} />
                          <input type="hidden" name="status" value="Applied" />
                          <input type="hidden" name="source" value="Company site" />
                          <Field label="Company" htmlFor={`g-c-${m.id}`}><TextInput id={`g-c-${m.id}`} name="company" defaultValue={g.company} required className="bg-background" /></Field>
                          <Field label="Role" htmlFor={`g-r-${m.id}`}><TextInput id={`g-r-${m.id}`} name="role" defaultValue={g.role} required className="bg-background" /></Field>
                          <CheckField id={`g-p-${m.id}`} name="prEligible" label="PR-eligible" />
                          <SubmitButton>Log</SubmitButton>
                        </ActionForm>
                        <ActionButton action={dismissGmailSuggestion.bind(null, m.id)} variant="ghost" size="lg">Not an application</ActionButton>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader><CardTitle className="text-lg">Last 8 weeks</CardTitle></CardHeader>
          <CardContent><ColumnChart label="Applications per week" data={s.weeks.map((w) => ({ label: fmtDate(w.start, { month: "numeric", day: "numeric" }), count: w.count }))} highlight={7} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-lg">Where they stand</CardTitle><CardDescription>{s.responseRate}% got a response</CardDescription></CardHeader>
          <CardContent><RowChart label="Applications by status" data={s.byStatus} /></CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-lg">Sources</CardTitle><CardDescription>{s.prShare}% count toward PR</CardDescription></CardHeader>
          <CardContent>{s.bySource.length ? <RowChart label="Applications by source" data={s.bySource} /> : <Empty>Log applications to see where they come from.</Empty>}</CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-lg">All applications</CardTitle>
            <CardDescription>{rows.length} application{rows.length === 1 ? "" : "s"}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <form className="flex flex-wrap items-end gap-2" role="search" aria-label="Filter applications">
              <Field label="Search" htmlFor="f-q" className="min-w-48 flex-1 sm:flex-none"><TextInput id="f-q" name="q" defaultValue={q} placeholder="Company or role" className="sm:w-56" /></Field>
              <Field label="Status" htmlFor="f-status"><Choice id="f-status" name="status" options={[["any", "Any status"], ...STATUSES.map((x) => [x, x] as const)]} defaultValue={status} className="w-40" /></Field>
              <Button type="submit" variant="outline" size="lg" className="h-11">Filter</Button>
            </form>
            {!rows.length ? <Empty>{apps.length ? "No matches." : "No applications logged yet."}</Empty> : (
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Applied</TableHead><TableHead>Role</TableHead><TableHead>Company</TableHead><TableHead>Source</TableHead><TableHead>Status</TableHead><TableHead><span className="sr-only">Actions</span></TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {(all ? rows : rows.slice(0, PAGE)).map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="whitespace-nowrap tabular-nums">{fmtDate(a.appliedOn, { month: "short", day: "numeric" })}</TableCell>
                      <TableCell className="min-w-44">
                        {a.link ? <a href={a.link} target="_blank" rel="noreferrer" className="font-medium hover:underline">{a.role}</a> : <span className="font-medium">{a.role}</span>}
                        {a.prEligible && <Badge variant="secondary" className="ml-2">PR</Badge>}
                        {a.noc && <span className="block text-xs text-muted-foreground">NOC {a.noc}</span>}
                      </TableCell>
                      <TableCell>{a.company}</TableCell>
                      <TableCell className="whitespace-nowrap">{a.source}</TableCell>
                      <TableCell><StatusSelect id={a.id} value={a.status} label={`Status for ${a.role} at ${a.company}`} /></TableCell>
                      <TableCell>
                        <ActionButton action={deleteApplication.bind(null, a.id)} variant="ghost" size="icon-lg" aria-label={`Delete ${a.role} at ${a.company}`}><Trash2 className="size-4" /></ActionButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {!all && rows.length > PAGE && (
              <Button asChild variant="outline" size="lg" className="h-11 justify-self-center">
                <a href={`/jobs?${new URLSearchParams({ q, status, all: "1" })}`}>Show all {rows.length}</a>
              </Button>
            )}
          </CardContent>
        </Card>
      </div>
    </PageShell>
  );
}
