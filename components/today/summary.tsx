import { Sparkles } from "lucide-react";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { writeSummary } from "@/lib/actions";
import { getSetting } from "@/lib/db";
import { getInbox, getUpcomingEvents } from "@/lib/google";
import { needsAttention } from "@/lib/google-parse";
import { getApplications, getKeyDates, getTasks, getWeeklyGoal } from "@/lib/queries";
import { jobStats } from "@/lib/stats";
import { addDays, diffDays, fmtDate, fmtTime, relDay, todayStr, type Period } from "@/lib/time";
import { templateBrief, type BriefFacts } from "@/lib/brief-template";

/** Collects the brief's facts as compact JSON for the AI summary. */
async function briefFacts(ownerId: string, period: Period) {
  const today = todayStr();
  const target = period === "evening" ? addDays(today, 1) : today;
  const [cal, mail, tasks, apps, dates, goal] = await Promise.all([getUpcomingEvents(), getInbox(), getTasks(ownerId), getApplications(ownerId), getKeyDates(ownerId), getWeeklyGoal(ownerId)]);
  const events = cal.ok ? cal.data : [];
  const s = jobStats(apps, today);
  return {
    period,
    date: fmtDate(today, { weekday: "long", month: "long", day: "numeric" }),
    schedule: events.filter((e) => e.day === target && (period !== "afternoon" || e.allDay || new Date(e.end).getTime() > Date.now())).map((e) => ({ time: e.allDay ? "all day" : fmtTime(e.start), title: e.title, interview: e.interview })),
    emailsNeedingReply: mail.ok ? needsAttention(mail.data).slice(0, 10).map((m) => ({ from: m.fromName, subject: m.subject })) : ("unavailable" as const),
    overdueTasks: tasks.filter((t) => !t.done && t.due && t.due < today).map((t) => t.title),
    dueTasks: tasks.filter((t) => !t.done && t.due && t.due >= today && t.due <= target).map((t) => t.title),
    doneToday: tasks.filter((t) => t.lastDone === today).map((t) => t.title),
    jobSearch: { appliedToday: s.today, appliedThisWeek: s.thisWeek, weeklyGoal: goal },
    upcomingInterviews: events.filter((e) => e.interview).slice(0, 5).map((e) => `${relDay(e.day, today)} ${e.allDay ? "" : fmtTime(e.start)} ${e.title}`),
    keyDates: dates.map((k) => ({ label: k.label, daysLeft: diffDays(today, k.date) })).filter((k) => k.daysLeft >= 0 && k.daysLeft <= 120),
  } satisfies BriefFacts & Record<string, unknown>;
}

export async function SummaryCard({ ownerId, period, demo }: { ownerId: string; period: Period; demo: boolean }) {
  const facts = await briefFacts(ownerId, period);
  const saved = demo ? "" : await getSetting(ownerId, `summary:${todayStr()}:${period}`);
  const summary = demo ? templateBrief(facts) : saved;
  return (
    <Card className="bg-accent/70 lg:col-span-3">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg"><span aria-hidden className="grid size-10 place-items-center rounded-xl bg-brand text-white"><Sparkles className="size-5" /></span>Your {period} brief</CardTitle>
        {!demo && (
          <CardAction>
            <ActionForm action={writeSummary} reset={false}>
              <input type="hidden" name="period" value={period} />
              <input type="hidden" name="payload" value={JSON.stringify(facts)} />
              <SubmitButton variant={summary ? "outline" : "default"}>{summary ? "Rewrite" : "Write my brief"}</SubmitButton>
            </ActionForm>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-2">
        {summary ? <p className="max-w-prose whitespace-pre-line leading-relaxed">{summary}</p> : <p className="text-muted-foreground">A short summary of everything below, written by AI.</p>}
        {demo && <p className="text-xs text-muted-foreground">In the demo this brief is built from a template. With a Groq API key, AI writes it.</p>}
      </CardContent>
    </Card>
  );
}
