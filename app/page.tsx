import { auth } from "@/auth";
import { db, getSetting } from "@/lib/db";
import { calendarEvents, gmailSearch, needsAttention, NEEDS_ATTENTION_QUERY, type CalEvent } from "@/lib/google";
import { addDays, currentPeriod, diffDays, fmtDate, fmtTime, relDay, todayStr, type Period } from "@/lib/time";
import { jobStats } from "@/lib/stats";
import { toggleTask, writeSummary } from "@/lib/actions";
import { groqEnabled } from "@/lib/groq";

export const dynamic = "force-dynamic";

const GREETING: Record<Period, string> = { morning: "Good morning", afternoon: "Good afternoon", evening: "Good evening" };

export default async function Today({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const { p } = await searchParams;
  const period: Period = p === "morning" || p === "afternoon" || p === "evening" ? p : currentPeriod();
  const session = await auth();
  const token = session?.accessToken;
  const today = todayStr();
  const tomorrow = addDays(today, 1);
  const now = Date.now();

  const [cal, mail, tasks, apps, keyDates, goalStr, summary] = await Promise.all([
    calendarEvents(token, today, addDays(today, 15)),
    gmailSearch(token, NEEDS_ATTENTION_QUERY, 20),
    db.task.findMany({ orderBy: [{ due: "asc" }, { createdAt: "asc" }] }),
    db.jobApplication.findMany({ orderBy: { appliedOn: "desc" } }),
    db.keyDate.findMany({ orderBy: { date: "asc" } }),
    getSetting("weeklyGoal", "10"),
    getSetting(`summary:${today}:${period}`),
  ]);

  const events = cal.ok ? cal.data : [];
  const todayEvents = events.filter((e) => e.day === today);
  const tomorrowEvents = events.filter((e) => e.day === tomorrow);
  const interviews = events.filter((e) => e.interview);
  const shown: CalEvent[] =
    period === "evening" ? tomorrowEvents : period === "afternoon" ? todayEvents.filter((e) => e.allDay || new Date(e.end).getTime() > now) : todayEvents;

  const inbox = mail.ok ? needsAttention(mail.data) : [];
  const open = tasks.filter((t) => !t.done);
  const horizon = period === "evening" ? tomorrow : today;
  const overdue = open.filter((t) => t.due && t.due < today);
  const dueNow = open.filter((t) => t.due && t.due >= today && t.due <= horizon);
  const dueWeek = open.filter((t) => t.due && t.due > horizon && t.due <= addDays(today, 7));
  const doneToday = tasks.filter((t) => t.lastDone === today);
  const s = jobStats(apps, today);
  const goal = Number(goalStr) || 10;
  const appliedToday = apps.filter((a) => a.appliedOn === today);
  const soonDates = keyDates.filter((k) => diffDays(today, k.date) >= 0 && diffDays(today, k.date) <= 120);

  const payload = JSON.stringify({
    period, today: fmtDate(today, { weekday: "long", month: "long", day: "numeric" }),
    schedule: shown.map((e) => ({ time: e.allDay ? "all day" : fmtTime(e.start), title: e.title, interview: e.interview })),
    emailsNeedingReply: inbox.slice(0, 10).map((m) => ({ from: m.fromName, subject: m.subject })),
    overdueTasks: overdue.map((t) => t.title),
    dueTasks: dueNow.map((t) => t.title),
    doneToday: doneToday.map((t) => t.title),
    jobSearch: { appliedToday: s.today, appliedThisWeek: s.thisWeek, weeklyGoal: goal },
    upcomingInterviews: interviews.slice(0, 5).map((e) => ({ when: `${relDay(e.day, today)} ${e.allDay ? "" : fmtTime(e.start)}`, title: e.title })),
    keyDates: soonDates.map((k) => ({ label: k.label, daysLeft: diffDays(today, k.date) })),
  });

  const first = session?.user?.name?.split(" ")[0];
  const scheduleTitle = period === "evening" ? "Tomorrow" : period === "afternoon" ? "Rest of today" : "Today’s schedule";

  return (
    <main>
      <section className={`hero ${period}`}>
        <div className="wrap">
          <p className="date">{fmtDate(today, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</p>
          <h1>{GREETING[period]}{first ? `, ${first}` : ""}</h1>
          <nav className="periods" aria-label="Brief">
            {(["morning", "afternoon", "evening"] as Period[]).map((x) => (
              <a key={x} href={`/?p=${x}`} aria-current={x === period ? "true" : undefined}>
                <span>{x[0].toUpperCase() + x.slice(1)} brief</span>
              </a>
            ))}
          </nav>
          <div className="kpis">
            <div className={`kpi ${interviews.some((e) => e.day === today) ? "alert" : ""}`}>
              <b>{interviews.filter((e) => e.day === today).length}</b><span>Interviews today</span>
            </div>
            <div className="kpi"><b>{mail.ok ? inbox.length : "–"}</b><span>Emails to answer</span></div>
            <div className={`kpi ${overdue.length ? "alert" : ""}`}>
              <b>{dueNow.length + overdue.length}</b><span>{overdue.length ? `Due, ${overdue.length} overdue` : "Tasks due"}</span>
            </div>
            <div className="kpi"><b>{s.today}</b><span>Applied today</span></div>
            <div className="kpi"><b>{s.thisWeek}<small style={{ fontSize: "0.5em", opacity: 0.7 }}>/{goal}</small></b><span>Applied this week</span></div>
          </div>
        </div>
      </section>

      <div className="wrap grid">
        {groqEnabled() && (
          <section className="card tint span3">
            <header>
              <h2>Your {period} brief</h2>
              <form action={writeSummary}>
                <input type="hidden" name="period" value={period} />
                <input type="hidden" name="payload" value={payload} />
                <button className="btn sm">{summary ? "Rewrite" : "Write my brief"}</button>
              </form>
            </header>
            {summary ? <p className="summary">{summary}</p> : <p className="empty">Tap “Write my brief” for a short summary of everything below.</p>}
          </section>
        )}

        <section className="card">
          <header><h2>{scheduleTitle}</h2><span className="muted small">{shown.length} event{shown.length === 1 ? "" : "s"}</span></header>
          {!cal.ok && <p className="err">Calendar: {cal.error}</p>}
          {cal.ok && !shown.length && <p className="empty">Nothing on the calendar.</p>}
          <ul className="sched">
            {shown.map((e) => {
              const st = new Date(e.start).getTime(), en = new Date(e.end).getTime();
              const cls = !e.allDay && en < now ? "past" : !e.allDay && st <= now && en > now ? "now" : "";
              return (
                <li key={e.id} className={cls}>
                  <time>{e.allDay ? "All day" : fmtTime(e.start)}</time>
                  <div>
                    {e.link?.startsWith("https://") ? <a href={e.link} target="_blank" rel="noreferrer">{e.title}</a> : <span>{e.title}</span>}
                    {e.interview && <span className="tag hot">Interview</span>}
                    {e.meet?.startsWith("https://") && <> <a className="small" href={e.meet} target="_blank" rel="noreferrer">Join</a></>}
                    {e.location && <div className="muted small">{e.location}</div>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="card">
          <header><h2>Needs your reply</h2><a className="small" href="https://mail.google.com/mail/u/0/#inbox" target="_blank" rel="noreferrer">Open Gmail</a></header>
          {!mail.ok && <p className="err">Gmail: {mail.error}</p>}
          {mail.ok && !inbox.length && <p className="empty">Inbox is clear. No unread mail from real people in the last 3 days.</p>}
          <ul className="list">
            {inbox.slice(0, 8).map((m) => (
              <li key={m.id}>
                <div className="grow">
                  <a className="title" href={m.link} target="_blank" rel="noreferrer">{m.subject}</a>
                  <span className="muted small">{m.fromName} · {relDay(todayStr(new Date(m.date)), today)}</span>
                </div>
              </li>
            ))}
          </ul>
          {inbox.length > 8 && <p className="muted small">+{inbox.length - 8} more in Gmail</p>}
        </section>

        <section className="card">
          <header><h2>{period === "evening" ? "Due by tomorrow" : "Due today"}</h2><a className="small" href="/tasks">All tasks</a></header>
          {!overdue.length && !dueNow.length && <p className="empty">Nothing due. </p>}
          <TaskList items={[...overdue, ...dueNow]} today={today} />
          {dueWeek.length > 0 && (
            <>
              <h3 style={{ marginTop: 14 }}>Later this week</h3>
              <TaskList items={dueWeek} today={today} />
            </>
          )}
        </section>

        <section className="card">
          <header><h2>Job search</h2><a className="small" href="/jobs">Log an application</a></header>
          <div className="meter" aria-label={`${s.thisWeek} of ${goal} this week`}><i style={{ width: `${Math.min(100, (s.thisWeek / goal) * 100)}%` }} /></div>
          <p className="muted small" style={{ marginTop: 0 }}>{s.thisWeek} of {goal} applications this week · {s.responseRate}% response rate overall</p>
          <div className="bars">
            {s.week.map((d) => (
              <div key={d.day} className={d.day === today ? "cur" : ""}>
                <b>{d.count || ""}</b>
                <i style={{ height: `${(d.count / Math.max(1, ...s.week.map((x) => x.count))) * 80}%` }} />
                {fmtDate(d.day, { weekday: "narrow" })}
              </div>
            ))}
          </div>
          {appliedToday.length > 0 && (
            <ul className="list" style={{ marginTop: 10 }}>
              {appliedToday.map((a) => (
                <li key={a.id}><div className="grow"><span className="title">{a.role}</span><span className="muted small">{a.company}{a.prEligible ? " · PR-eligible" : ""}</span></div></li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <header><h2>Interviews coming up</h2><span className="muted small">Next 14 days</span></header>
          {!interviews.length && <p className="empty">No interviews on your calendar. Events with “interview”, “screening” or “recruiter” in the title show here.</p>}
          <ul className="list">
            {interviews.slice(0, 6).map((e) => (
              <li key={e.id}><div className="grow"><span className="title">{e.title}</span><span className="muted small">{relDay(e.day, today)}{e.allDay ? "" : `, ${fmtTime(e.start)}`}</span></div></li>
            ))}
          </ul>
        </section>

        <section className="card">
          <header><h2>{period === "evening" ? "Done today" : "Key dates"}</h2><a className="small" href="/tracking">Tracking</a></header>
          {period === "evening" ? (
            doneToday.length ? (
              <ul className="list">{doneToday.map((t) => <li key={t.id}><span className="tag okt">Done</span><span className="grow">{t.title}</span></li>)}</ul>
            ) : <p className="empty">No tasks checked off yet today.</p>
          ) : soonDates.length ? (
            <ul className="list">
              {soonDates.map((k) => {
                const n = diffDays(today, k.date);
                return <li key={k.id}><div className="grow"><span className="title">{k.label}</span><span className="muted small">{fmtDate(k.date, { month: "short", day: "numeric", year: "numeric" })}</span></div><span className={n <= 60 ? "overdue" : ""}>{n} days</span></li>;
              })}
            </ul>
          ) : <p className="empty">No deadlines in the next 120 days. Add your PGWP expiry on the Tracking page.</p>}
        </section>
      </div>
    </main>
  );
}

function TaskList({ items, today }: { items: { id: string; title: string; due: string | null; category: string; repeat: string }[]; today: string }) {
  return (
    <ul className="list">
      {items.map((t) => (
        <li key={t.id}>
          <form action={toggleTask}><input type="hidden" name="id" value={t.id} /><button className="tick" aria-label={`Complete ${t.title}`} /></form>
          <div className="grow">
            <span className="title">{t.title}</span>
            <span className={`small ${t.due && t.due < today ? "overdue" : "muted"}`}>
              {t.due ? relDay(t.due, today) : "No date"} · {t.category}{t.repeat !== "none" ? ` · repeats ${t.repeat}` : ""}
            </span>
          </div>
        </li>
      ))}
    </ul>
  );
}
