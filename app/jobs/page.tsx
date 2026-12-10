import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Mail, Plus, Trash2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ActionButton } from "@/components/action-button";
import { CheckField, Choice, TextInput } from "@/components/form-controls";
import { Field } from "@/components/field";
import { Empty, PageShell } from "@/components/page-shell";
import { CardHead } from "@/components/card-head";
import { ColumnChart, RowChart } from "@/components/charts";
import { StatusSelect } from "@/components/jobs/status-select";
import { GmailSync } from "@/components/jobs/gmail-sync";
import { addApplication, deleteApplication, setWeeklyGoal, updateApplication } from "@/lib/actions";
import { lastSyncedAt } from "@/lib/job-sync";
import { getApplications, getWeeklyGoal } from "@/lib/queries";
import { jobStats, SOURCES, STATUSES } from "@/lib/stats";
import { fmtDate, relDay, relDayInline, todayStr } from "@/lib/time";
import { cn } from "@/lib/utils";
import { getViewer } from "@/lib/viewer";
import { db, getSetting } from "@/lib/db";
import { SegmentTabs } from "@/components/segment-tabs";
import { LeadsView } from "@/components/jobs/leads";
import { QUOTA_KEY, fantasticEnabled, parseQuota } from "@/lib/routines/job-search";

export const metadata: Metadata = { title: "Jobs" };
export const dynamic = "force-dynamic";
export const maxDuration = 60; // the Gmail sync runs as a server action from this page

function Stat({ value, label, sub, accent }: { value: React.ReactNode; label: string; sub?: string; accent?: boolean }) {
  return (
    <div className="flex flex-col-reverse border-border px-4 py-3">
      {sub && <dd className="text-xs text-muted-foreground">{sub}</dd>}
      <dt className="text-[13px] font-medium">{label}</dt>
      <dd className={cn("font-heading text-[28px] font-semibold leading-tight tabular-nums tracking-tight", accent && "text-brand-ink dark:text-brand")}>{value}</dd>
    </div>
  );
}

const gmailLink = (id: string) => `https://mail.google.com/mail/u/0/#all/${id}`;

export default async function Jobs({ searchParams }: { searchParams: Promise<{ q?: string; status?: string; platform?: string; all?: string; tab?: string; tier?: string }> }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/signin");
  const { q = "", status = "any", platform = "any", all, tab, tier = "all" } = await searchParams;
  const leadsTab = tab === "leads";
  const PAGE = 20;
  const today = todayStr();
  const [apps, goal, lastAt, leads, lastRun, quota] = await Promise.all([
    getApplications(viewer.ownerId),
    getWeeklyGoal(viewer.ownerId),
    viewer.demo ? Promise.resolve(null) : lastSyncedAt(viewer.ownerId),
    db.jobLead.findMany({ where: { ownerId: viewer.ownerId, status: { in: ["new", "saved"] } }, take: 300, orderBy: { foundOn: "desc" } }),
    db.routineRun.findFirst({ where: { ownerId: viewer.ownerId, kind: "jobSearch", status: { not: "running" } }, orderBy: { startedAt: "desc" } }),
    viewer.demo ? Promise.resolve(null) : getSetting(viewer.ownerId, QUOTA_KEY, "").then(parseQuota),
  ]);
  const s = jobStats(apps, today);
  const flagged = apps.filter((a) => a.needsCheck);
  const platforms = [...new Set(apps.map((a) => a.source))].sort();
  const needle = q.toLowerCase().trim();
  const rows = apps.filter((a) =>
    (status === "any" || a.status === status) &&
    (platform === "any" || a.source === platform) &&
    (!needle || `${a.company} ${a.role} ${a.notes ?? ""}`.toLowerCase().includes(needle))
  );
  const funnelMax = Math.max(1, s.funnel[0].count);
  const newToday = leads.filter((l) => l.status === "new" && l.foundOn === today).length;
  const tabs = (
    <div className="mb-3">
      <SegmentTabs label="Jobs views" items={[
        { href: "/jobs", label: "Applications", current: !leadsTab },
        { href: "/jobs?tab=leads", label: <>Leads{newToday > 0 && <span className="text-muted-foreground">· {newToday} new</span>}</>, current: leadsTab },
      ]} />
    </div>
  );

  if (leadsTab) {
    return (
      <PageShell title="Job search" description="Postings the daily search found for your search profile. Save the ones you like, mark them applied when you do.">
        {tabs}
        <LeadsView
          leads={leads} today={today} tier={tier} demo={viewer.demo} source={fantasticEnabled()} credits={quota ? { left: quota.jobsRemaining, limit: quota.jobsLimit, resetsOn: quota.resetsOn } : null}
          lastRun={lastRun ? { at: lastRun.finishedAt ?? lastRun.startedAt, summary: lastRun.summary, status: lastRun.status } : null}
          appliedThisWeek={s.thisWeek} goal={goal}
        />
      </PageShell>
    );
  }

  return (
    <PageShell
      title="Job search"
      description={`${s.total} applications, ${s.last30} in the last 30 days and ${s.today} today. Read from your Gmail confirmations.`}
    >
      {tabs}
      <div className="grid gap-3 lg:grid-cols-3">
        <div className="lg:col-span-3"><GmailSync lastAt={lastAt} demo={viewer.demo} /></div>

        <dl className="grid grid-cols-2 overflow-hidden rounded-xl bg-card ring-1 ring-border sm:grid-cols-3 lg:col-span-3 xl:grid-cols-5 [&>*]:border-b [&>*]:border-r xl:[&>*]:border-b-0 xl:[&>*:last-child]:border-r-0">
          <Stat value={s.total} label="Applied" sub="Last 6 months" />
          <Stat value={<>{s.thisWeek}<span className="text-sm font-normal tracking-normal text-muted-foreground"> of {goal}</span></>} label="This week" sub={s.thisWeek >= goal ? "Goal reached" : `${goal - s.thisWeek} to go`} accent={s.thisWeek >= goal} />
          <Stat value={`${s.responseRate}%`} label="Heard back" sub={`${s.replies} replies, rejections included`} />
          <Stat value={`${s.interviewRate}%`} label="Got an interview" sub={`${s.interviews} interview${s.interviews === 1 ? "" : "s"}, ${s.offers} offer${s.offers === 1 ? "" : "s"}`} accent={s.interviews > 0} />
          <Stat value={s.avgReplyDays === null ? "–" : `${s.avgReplyDays}d`} label="To first reply" sub="Average wait" />
        </dl>

        {flagged.length > 0 && (
          <Card className="bg-accent/50 ring-brand/20 lg:col-span-3">
            <CardHead title={`Check ${flagged.length} application${flagged.length === 1 ? "" : "s"}`} desc="The confirmation email didn’t say clearly which company or role. Fix it once and it’s counted right." />
            <CardContent>
              <ul className="grid gap-2">
                {flagged.slice(0, 8).map((a) => (
                  <li key={a.id} className="grid gap-2 rounded-lg bg-card p-3 ring-1 ring-border">
                    <p className="text-xs text-muted-foreground">
                      {a.source}, applied {relDayInline(a.appliedOn, today)}
                      {a.gmailId && <>. <a href={gmailLink(a.gmailId)} target="_blank" rel="noreferrer" className="font-medium text-brand-ink underline-offset-2 hover:underline">Open the email</a></>}
                    </p>
                    <div className="flex flex-wrap items-end gap-2">
                      <ActionForm action={updateApplication} reset={false} className="grid flex-1 gap-2 sm:grid-cols-[1fr_1fr_10rem_auto] sm:items-end">
                        <input type="hidden" name="id" value={a.id} />
                        <Field label="Company" htmlFor={`c-${a.id}`}><TextInput id={`c-${a.id}`} name="company" defaultValue={/^unknown/i.test(a.company) ? "" : a.company} required /></Field>
                        <Field label="Role" htmlFor={`r-${a.id}`}><TextInput id={`r-${a.id}`} name="role" defaultValue={/^unknown/i.test(a.role) ? "" : a.role} required /></Field>
                        <Field label="Platform" htmlFor={`p-${a.id}`}><Choice id={`p-${a.id}`} name="source" options={SOURCES} defaultValue={a.source} /></Field>
                        <SubmitButton>Save</SubmitButton>
                      </ActionForm>
                      <ActionButton action={deleteApplication.bind(null, a.id)} variant="ghost" className="h-9 md:h-8">Not an application</ActionButton>
                    </div>
                  </li>
                ))}
              </ul>
              {flagged.length > 8 && <p className="mt-2 text-xs text-muted-foreground">{flagged.length - 8} more after these.</p>}
            </CardContent>
          </Card>
        )}

        <Card className="lg:col-span-2">
          <CardHead title="Applications per week" desc="Last 12 weeks" />
          <CardContent><ColumnChart label="Applications per week" data={s.weeks.map((w) => ({ label: fmtDate(w.start, { month: "short", day: "numeric" }), count: w.count }))} highlight={11} /></CardContent>
        </Card>

        <Card>
          <CardHead title="Funnel" desc="How far your applications get" />
          <CardContent>
            <ol className="grid gap-3">
              {s.funnel.map((f, i) => (
                <li key={f.label} className="grid gap-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium">{f.label}</span>
                    <span className="tabular-nums text-muted-foreground"><span className="font-semibold text-foreground">{f.count}</span>{i > 0 && `, ${s.total ? Math.round((f.count / s.total) * 100) : 0}%`}</span>
                  </div>
                  <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-muted">
                    <div className={cn("h-full rounded-full", i === 0 ? "bg-foreground" : "bg-brand")} style={{ width: `${Math.max(f.count ? 3 : 0, (f.count / funnelMax) * 100)}%`, opacity: 1 - i * 0.15 }} />
                  </div>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHead title="By platform" desc="Where you apply and where you hear back" />
          <CardContent>
            {!s.byPlatform.length ? <Empty>Nothing yet. Applications appear here as they’re read from Gmail.</Empty> : (
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Platform</TableHead><TableHead className="text-right">Applied</TableHead><TableHead className="w-[40%]">Heard back</TableHead><TableHead className="text-right">Interviews</TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {s.byPlatform.map((p) => (
                    <TableRow key={p.label}>
                      <TableCell className="font-medium">{p.label}</TableCell>
                      <TableCell className="text-right tabular-nums">{p.count}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-brand" style={{ width: `${p.replyRate}%` }} /></div>
                          <span className="w-10 text-right text-sm tabular-nums">{p.replyRate}%</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums">{p.interviews}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHead title="Where they stand" desc="Updated from replies in Gmail" />
          <CardContent><RowChart label="Applications by status" data={s.byStatus} /></CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHead title="All applications" desc={`${rows.length} application${rows.length === 1 ? "" : "s"}`} />
          <CardContent className="grid gap-3">
            <form className="flex flex-wrap items-end gap-2" role="search" aria-label="Filter applications">
              <Field label="Search" htmlFor="f-q" className="min-w-48 flex-1 sm:flex-none"><TextInput id="f-q" name="q" defaultValue={q} placeholder="Company or role" className="sm:w-56" /></Field>
              <Field label="Status" htmlFor="f-status"><Choice id="f-status" name="status" options={[["any", "Any status"], ...STATUSES.map((x) => [x, x] as const)]} defaultValue={status} className="w-40" /></Field>
              <Field label="Platform" htmlFor="f-platform"><Choice id="f-platform" name="platform" options={[["any", "Any platform"], ...platforms.map((x) => [x, x] as const)]} defaultValue={platform} className="w-44" /></Field>
              <Button type="submit" variant="outline" className="h-9 md:h-8">Filter</Button>
            </form>
            {!rows.length ? <Empty>{apps.length ? "No matches." : "No applications yet. They appear here once your confirmation emails are read."}</Empty> : (
              <Table>
                <TableHeader>
                  <TableRow><TableHead>Applied</TableHead><TableHead>Role</TableHead><TableHead>Company</TableHead><TableHead>Platform</TableHead><TableHead>Status</TableHead><TableHead>Last update</TableHead><TableHead><span className="sr-only">Actions</span></TableHead></TableRow>
                </TableHeader>
                <TableBody>
                  {(all ? rows : rows.slice(0, PAGE)).map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="whitespace-nowrap tabular-nums">{fmtDate(a.appliedOn, { month: "short", day: "numeric" })}</TableCell>
                      <TableCell className="min-w-44">
                        {a.link ? <a href={a.link} target="_blank" rel="noreferrer" className="font-medium hover:underline">{a.role}</a> : <span className="font-medium">{a.role}</span>}
                        {a.needsCheck && <Badge variant="brand" className="ml-2">Check</Badge>}
                        {a.prEligible && <Badge variant="secondary" className="ml-2">PR</Badge>}
                      </TableCell>
                      <TableCell>{a.company}</TableCell>
                      <TableCell className="whitespace-nowrap">{a.source}</TableCell>
                      <TableCell><StatusSelect id={a.id} value={a.status} label={`Status for ${a.role} at ${a.company}`} /></TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">{a.statusOn && a.statusOn !== a.appliedOn ? relDay(a.statusOn, today) : "–"}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        {a.gmailId && (
                          <Button asChild variant="ghost" size="icon">
                            <a href={gmailLink(a.gmailId)} target="_blank" rel="noreferrer" aria-label={`Open the confirmation email for ${a.role} at ${a.company}`}><Mail className="size-4" /></a>
                          </Button>
                        )}
                        <ActionButton action={deleteApplication.bind(null, a.id)} variant="ghost" size="icon" aria-label={`Delete ${a.role} at ${a.company}`}><Trash2 className="size-4" /></ActionButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {!all && rows.length > PAGE && (
              <Button asChild variant="outline" className="justify-self-center">
                <a href={`/jobs?${new URLSearchParams({ q, status, platform, all: "1" })}`}>Show all {rows.length}</a>
              </Button>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <details className="group">
            <summary className="flex min-h-7 cursor-pointer list-none items-center gap-2.5 px-(--card-spacing) [&::-webkit-details-marker]:hidden">
              <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-md ring-1 ring-border"><Plus className="size-4 transition-transform group-open:rotate-45" /></span>
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-heading text-sm font-semibold">Add one by hand, or change your goal</span>
                <span className="text-[13px] text-muted-foreground">Only for applications that never sent a confirmation email</span>
              </span>
            </summary>
            <div className="grid gap-5 px-(--card-spacing) pt-4 lg:grid-cols-[1fr_auto]">
              <ActionForm action={addApplication} className="grid gap-3 sm:grid-cols-2">
                <Field label="Company" htmlFor="a-company"><TextInput id="a-company" name="company" required autoComplete="organization" /></Field>
                <Field label="Role" htmlFor="a-role"><TextInput id="a-role" name="role" required /></Field>
                <Field label="Applied on" htmlFor="a-date"><TextInput id="a-date" type="date" name="appliedOn" defaultValue={today} required /></Field>
                <Field label="Platform" htmlFor="a-source"><Choice id="a-source" name="source" options={SOURCES} /></Field>
                <Field label="NOC code (optional)" htmlFor="a-noc"><TextInput id="a-noc" name="noc" inputMode="numeric" pattern="\d{5}" placeholder="21232" /></Field>
                <Field label="Job link (optional)" htmlFor="a-link"><TextInput id="a-link" name="link" type="url" placeholder="https://" /></Field>
                <input type="hidden" name="status" value="Applied" />
                <CheckField id="a-pr" name="prEligible" label="Counts toward PR (TEER 0–3)" />
                <SubmitButton>Log application</SubmitButton>
              </ActionForm>
              <ActionForm action={setWeeklyGoal} reset={false} className="flex items-end gap-2 self-start">
                <Field label="Weekly goal" htmlFor="goal" className="w-28"><TextInput id="goal" type="number" name="goal" min={1} max={200} defaultValue={goal} /></Field>
                <SubmitButton variant="outline">Set goal</SubmitButton>
              </ActionForm>
            </div>
          </details>
        </Card>
      </div>
    </PageShell>
  );
}
