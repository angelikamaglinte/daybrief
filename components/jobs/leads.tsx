import Link from "next/link";
import type { JobLead } from "@prisma/client";
import { ExternalLink } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionButton } from "@/components/action-button";
import { CardHead, pill } from "@/components/card-head";
import { Empty } from "@/components/page-shell";
import { markLeadApplied, runRoutineNow, setLeadStatus } from "@/lib/routine-actions";
import { fitLabel } from "@/lib/routines/leads";
import { fmtDate, relDayInline, todayStr } from "@/lib/time";
import { cn } from "@/lib/utils";

const k = (n: number) => `$${Math.round(n / 1000)}k`;
export const salaryText = (l: Pick<JobLead, "salaryMin" | "salaryMax">) =>
  l.salaryMin && l.salaryMax && l.salaryMin !== l.salaryMax ? `${k(l.salaryMin)}–${k(l.salaryMax)}` : l.salaryMax || l.salaryMin ? k((l.salaryMax || l.salaryMin)!) : null;

function Stat({ value, label }: { value: React.ReactNode; label: string }) {
  return (
    <div className="flex flex-col-reverse px-4 py-3">
      <dt className="text-[12.5px] text-muted-foreground">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums tracking-tight">{value}</dd>
    </div>
  );
}

function Fit({ fit }: { fit: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
      <span aria-hidden className="relative h-1.5 w-11 overflow-hidden rounded-full bg-muted">
        <span className="absolute inset-y-0 left-0 rounded-full bg-brand" style={{ width: `${fit}%` }} />
      </span>
      {fitLabel(fit)}
    </span>
  );
}

function Row({ l, today }: { l: JobLead; today: string }) {
  const name = ` ${l.title} at ${l.company}`;
  const sal = salaryText(l);
  return (
    <TableRow className="align-top">
      <TableCell className="min-w-56 whitespace-normal">
        <div className="font-medium">{l.title}</div>
        <div className="text-xs text-muted-foreground">{l.company}, {l.agency ? "via agency" : "direct employer"}</div>
        {l.fitNote && <div className="text-xs text-muted-foreground">{l.fitNote}</div>}
      </TableCell>
      <TableCell className="min-w-32 whitespace-normal">{l.location}{l.arrangement && <div className="text-xs text-muted-foreground">{l.arrangement}</div>}</TableCell>
      <TableCell className="whitespace-normal">
        {sal ?? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-900 dark:bg-amber-500/15 dark:text-amber-200">Not listed</span>}
        {sal && l.salaryNote && <div className="text-xs text-brand-ink dark:text-brand">{l.salaryNote.replace("Below your", "Below")}</div>}
      </TableCell>
      <TableCell className="min-w-28 whitespace-normal">{l.employment ?? <span className="text-muted-foreground">Not stated</span>}</TableCell>
      <TableCell className="whitespace-nowrap">
        {fmtDate(l.postedOn, { month: "short", day: "numeric" })}
        {l.closesOn && <div className="text-xs text-muted-foreground">closes {relDayInline(l.closesOn, today)}</div>}
      </TableCell>
      <TableCell className="whitespace-normal tabular-nums">
        {l.noc ? <>{l.noc}<div className="text-xs text-muted-foreground">TEER {l.teer}</div></> : <span className="text-xs text-muted-foreground">Unclear</span>}
      </TableCell>
      <TableCell><Fit fit={l.fit} /></TableCell>
      <TableCell>
        <div className="flex justify-end gap-1">
          <a href={l.url} target="_blank" rel="noopener noreferrer" className={pill}>Open<span className="sr-only">{name} (opens in a new tab)</span><ExternalLink className="size-3" aria-hidden /></a>
          {l.status === "saved" ? (
            <ActionButton action={markLeadApplied.bind(null, l.id)} size="sm" className="h-7">Applied<span className="sr-only">{name}</span></ActionButton>
          ) : (
            <ActionButton action={setLeadStatus.bind(null, l.id, "saved")} variant="outline" size="sm" className="h-7">Save<span className="sr-only">{name}</span></ActionButton>
          )}
          <ActionButton action={setLeadStatus.bind(null, l.id, l.status === "saved" ? "new" : "dismissed")} variant="ghost" size="sm" className="h-7 text-muted-foreground">
            {l.status === "saved" ? "Unsave" : "Dismiss"}<span className="sr-only">{name}</span>
          </ActionButton>
        </div>
      </TableCell>
    </TableRow>
  );
}

export type LeadsProps = {
  leads: JobLead[]; today: string; tier: string; demo: boolean; source: boolean; credits?: { left: number; limit: number; resetsOn: string | null } | null;
  lastRun: { at: Date; summary: string; status: string } | null; appliedThisWeek: number; goal: number;
};

export function LeadsView({ leads, today, tier, demo, source, credits, lastRun, appliedThisWeek, goal }: LeadsProps) {
  const active = leads.filter((l) => l.status === "new" || l.status === "saved");
  const saved = active.filter((l) => l.status === "saved");
  const shown = (tier === "saved" ? saved : active.filter((l) => tier === "all" || String(l.tier) === tier))
    .sort((a, b) => (a.status === "saved" ? -1 : 0) - (b.status === "saved" ? -1 : 0) || b.foundOn.localeCompare(a.foundOn) || a.tier - b.tier || b.fit - a.fit);
  const main = shown.filter((l) => !l.review);
  const check = shown.filter((l) => l.review);
  const chips: [string, string][] = [["all", "All tiers"], ["1", "Priority 1"], ["2", "Priority 2"], ["3", "Priority 3"], ["saved", `Saved (${saved.length})`]];
  const head = (
    <TableHeader>
      <TableRow>
        <TableHead>Role</TableHead><TableHead>Location</TableHead><TableHead>Salary</TableHead><TableHead>Type</TableHead>
        <TableHead>Posted</TableHead><TableHead>Possible NOC</TableHead><TableHead>Fit</TableHead><TableHead className="text-right">Actions</TableHead>
      </TableRow>
    </TableHeader>
  );

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
        <span className="min-w-0 basis-full sm:flex-1 sm:basis-0">
          {lastRun
            ? <>Last search {relDayInline(todayStr(lastRun.at), today)} at {lastRun.at.toLocaleTimeString("en-US", { timeZone: process.env.TIME_ZONE || "America/Edmonton", hour: "numeric", minute: "2-digit" })}: {lastRun.summary}</>
            : "No search has run yet."}
        </span>
        <Link href="/routines" className={pill}>Search profile</Link>
        <ActionButton action={runRoutineNow.bind(null, "jobSearch")} variant="outline" size="sm" className="h-7" disabled={demo || !source} pendingLabel="Searching…">Run now</ActionButton>
      </div>

      {!source && !demo && (
        <Card className="bg-accent/50 ring-brand/20">
          <CardContent className="text-[13px]">
            <p className="font-medium">Connect JSearch to turn on the daily search</p>
            <p className="mt-1 text-muted-foreground">Subscribe to JSearch&apos;s free Basic plan on RapidAPI, then add your RapidAPI key in Vercel as <code>JSEARCH_API_KEY</code> (Settings, Environment Variables) and redeploy.</p>
          </CardContent>
        </Card>
      )}

      <dl className="grid grid-cols-2 overflow-hidden rounded-xl bg-card ring-1 ring-border sm:grid-cols-3 lg:grid-cols-5 [&>*]:border-b [&>*]:border-r [&>*:last-child]:col-span-2 sm:[&>*:last-child]:col-span-1 lg:[&>*]:border-b-0 lg:[&>*:last-child]:border-r-0">
        <Stat value={active.filter((l) => l.foundOn === today).length} label="New today" />
        <Stat value={active.filter((l) => l.tier === 1).length} label="Priority 1 roles" />
        <Stat value={active.filter((l) => l.teer && Number(l.teer) <= 3).length} label="Possible TEER 0–3" />
        <Stat value={saved.length} label="Saved, not applied" />
        <Stat value={<>{appliedThisWeek}<span className="text-sm font-normal text-muted-foreground"> of {goal}</span></>} label="Applied this week" />
      </dl>

      <Card>
        <CardHead
          title="Leads"
          desc={`${active.length} open`}
        />
        <CardContent>
            <nav aria-label="Filter leads" className="mb-3 flex flex-wrap gap-1">
              {chips.map(([v, label]) => (
                <Link key={v} href={`/jobs?tab=leads&tier=${v}`} aria-current={tier === v ? "true" : undefined}
                  className={cn("inline-flex h-7 items-center rounded-md border px-2.5 text-[12.5px] text-muted-foreground hover:text-foreground", tier === v && "border-foreground/25 text-foreground")}>
                  {label}
                </Link>
              ))}
            </nav>
          {!shown.length ? (
            <Empty>{tier === "saved" ? "Nothing saved yet. Save a lead to keep it here until you apply." : "No open leads. The next search runs on schedule, or press Run now."}</Empty>
          ) : (
            <Table>
              {head}
              <TableBody>
                {main.map((l) => <Row key={l.id} l={l} today={today} />)}
                {check.length > 0 && (
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={8} className="pt-4">
                      <span className="font-semibold">Check these</span>
                      <span className="text-muted-foreground"> · salary not listed or PR fit unclear ({check.length})</span>
                    </TableCell>
                  </TableRow>
                )}
                {check.map((l) => <Row key={l.id} l={l} today={today} />)}
              </TableBody>
            </Table>
          )}
          <p className="mt-3 text-xs text-muted-foreground">
            From JSearch (Google for Jobs: LinkedIn, Indeed, Glassdoor and company sites).{credits ? ` ${credits.left} of ${credits.limit} free searches left${credits.resetsOn ? ` until ${fmtDate(credits.resetsOn, { month: "short", day: "numeric" })}` : ""}.` : ""} NOC and TEER are a guess from the title and duties; actual eligibility depends on the real duties and the immigration program&apos;s rules.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
