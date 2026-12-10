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
    <Card className="bg-accent/50 ring-brand/20">
      <CardHeader className="min-h-7 items-center">
        <CardTitle>Your {period} brief</CardTitle>
        {!demo && (
          <CardAction>
            <ActionForm action={writeSummary} reset={false}>
              <input type="hidden" name="period" value={period} />
              <input type="hidden" name="payload" value={JSON.stringify(facts)} />
              <SubmitButton size="sm" className="h-7 md:h-7" variant={summary ? "outline" : "default"}>{summary ? "Rewrite" : "Write my brief"}</SubmitButton>
            </ActionForm>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="grid gap-2">
        {summary ? <BriefText text={summary} /> : <p className="text-[13px] text-muted-foreground">A short summary of everything below, written by AI.</p>}
        {demo && <p className="text-xs text-muted-foreground">In the demo this brief is built from a template. With a Groq API key, AI writes it.</p>}
      </CardContent>
    </Card>
  );
}

/** The brief as short bullet lines, one thought per line. */
function BriefText({ text }: { text: string }) {
  const lines = text.split("\n").map((l) => l.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean);
  return (
    <ul className="grid max-w-prose gap-1.5">
      {lines.map((l, i) => (
        <li key={i} className="flex gap-2 text-[13.5px] leading-snug">
          <span aria-hidden className="mt-[7px] size-1 shrink-0 rounded-full bg-brand" />{l}
        </li>
      ))}
    </ul>
  );
}
