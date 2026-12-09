import { auth } from "@/auth";
import { db, getSetting } from "@/lib/db";
import { addApplication, deleteApplication, dismissGmailSuggestion, setWeeklyGoal } from "@/lib/actions";
import { APPLICATION_QUERY, gmailSearch, guessApplication } from "@/lib/google";
import { jobStats, SOURCES, STATUSES } from "@/lib/stats";
import { fmtDate, relDay, todayStr } from "@/lib/time";
import StatusSelect from "@/components/StatusSelect";

export const dynamic = "force-dynamic";

export default async function Jobs({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const { q = "", status = "" } = await searchParams;
  const session = await auth();
  const today = todayStr();
  const [apps, goalStr, dismissed, gm] = await Promise.all([
    db.jobApplication.findMany({ orderBy: [{ appliedOn: "desc" }, { createdAt: "desc" }] }),
    getSetting("weeklyGoal", "10"),
    getSetting("dismissedGmail", ""),
    gmailSearch(session?.accessToken, APPLICATION_QUERY, 15),
  ]);
  const goal = Number(goalStr) || 10;
  const s = jobStats(apps, today);
  const logged = new Set(apps.map((a) => a.gmailId).filter(Boolean));
  const skip = new Set(dismissed.split(","));
  const suggestions = gm.ok ? gm.data.filter((m) => !logged.has(m.id) && !skip.has(m.id)) : [];
  const needle = q.toLowerCase();
  const rows = apps.filter((a) => (!status || a.status === status) && (!needle || `${a.company} ${a.role} ${a.notes ?? ""}`.toLowerCase().includes(needle)));
  const maxWeek = Math.max(1, ...s.weeks.map((w) => w.count));
  const maxDay = Math.max(1, ...s.week.map((d) => d.count));
  const maxStatus = Math.max(1, ...s.byStatus.map((x) => x.count));

  return (
    <main className="wrap">
      <div className="pagehead">
        <h1>{s.thisWeek >= goal ? "Weekly goal reached" : `${s.thisWeek} of ${goal} applications this week`}</h1>
        <p className="muted">{s.today} today · {s.last30} in the last 30 days · {s.total} total</p>
      </div>

      <div className="grid">
        <section className="card span2">
          <header><h2>Log an application</h2></header>
          <form action={addApplication} className="row">
            <label className="f-grow">Company<input name="company" required /></label>
            <label className="f-grow">Role<input name="role" required /></label>
            <label className="f-sm">Applied on<input type="date" name="appliedOn" defaultValue={today} /></label>
            <label className="f-sm">Source<select name="source">{SOURCES.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="f-sm">NOC code<input name="noc" inputMode="numeric" placeholder="e.g. 21232" /></label>
            <label className="f-grow">Job link<input name="link" type="url" placeholder="https://" /></label>
            <label className="check"><input type="checkbox" name="prEligible" /> Counts toward PR (TEER 0–3)</label>
            <button className="btn">Log it</button>
          </form>
        </section>

        <section className="card tint">
          <header><h2>This week</h2>
            <form action={setWeeklyGoal} className="row" style={{ gap: 6 }}>
              <label style={{ width: 90 }}>Weekly goal<input type="number" name="goal" min={1} max={200} defaultValue={goal} /></label>
              <button className="btn ghost sm">Set</button>
            </form>
          </header>
          <div className="meter"><i style={{ width: `${Math.min(100, (s.thisWeek / goal) * 100)}%` }} /></div>
          <div className="bars">
            {s.week.map((d) => (
              <div key={d.day} className={d.day === today ? "cur" : ""}>
                <b>{d.count || ""}</b><i style={{ height: `${(d.count / maxDay) * 80}%` }} />{fmtDate(d.day, { weekday: "short" })}
              </div>
            ))}
          </div>
        </section>

        {suggestions.length > 0 && (
          <section className="card span3">
            <header><h2>Spotted in Gmail</h2><span className="muted small">Application confirmations from the last 14 days that aren’t logged yet</span></header>
            <ul className="list">
              {suggestions.slice(0, 8).map((m) => {
                const g = guessApplication(m);
                return (
                  <li key={m.id} style={{ flexDirection: "column", alignItems: "stretch" }}>
                    <span className="muted small">{m.fromName} · {relDay(todayStr(new Date(m.date)), today)} · <a href={m.link} target="_blank" rel="noreferrer">{m.subject}</a></span>
                    <div className="row" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
                      <form action={addApplication} className="row" style={{ flex: 1 }}>
                        <input type="hidden" name="gmailId" value={m.id} />
                        <input type="hidden" name="appliedOn" value={todayStr(new Date(m.date))} />
                        <label className="f-grow">Company<input name="company" defaultValue={g.company} required /></label>
                        <label className="f-grow">Role<input name="role" defaultValue={g.role} required /></label>
                        <label className="check"><input type="checkbox" name="prEligible" /> PR-eligible</label>
                        <button className="btn sm">Log</button>
                      </form>
                      <form action={dismissGmailSuggestion}><input type="hidden" name="gmailId" value={m.id} /><button className="btn ghost sm">Not an application</button></form>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {!gm.ok && <p className="err span3">Gmail: {gm.error}</p>}

        <section className="card">
          <header><h2>Last 8 weeks</h2></header>
          <div className="bars">
            {s.weeks.map((w, i) => (
              <div key={w.start} className={i === 7 ? "cur" : ""}>
                <b>{w.count || ""}</b><i style={{ height: `${(w.count / maxWeek) * 80}%` }} />{fmtDate(w.start, { month: "numeric", day: "numeric" })}
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <header><h2>Where they stand</h2><span className="muted small">{s.responseRate}% got a response</span></header>
          {s.byStatus.map((x) => (
            <div className="hbar" key={x.label}><span>{x.label}</span><span className="track"><i style={{ width: `${(x.count / maxStatus) * 100}%` }} /></span><b>{x.count}</b></div>
          ))}
        </section>

        <section className="card">
          <header><h2>Sources</h2><span className="muted small">{s.prShare}% PR-eligible</span></header>
          {!s.bySource.length && <p className="empty">Log applications to see where they come from.</p>}
          {s.bySource.map((x) => (
            <div className="hbar" key={x.label}><span>{x.label}</span><span className="track"><i style={{ width: `${(x.count / Math.max(1, s.bySource[0].count)) * 100}%` }} /></span><b>{x.count}</b></div>
          ))}
        </section>

        <section className="card span3">
          <header>
            <h2>All applications</h2>
            <form className="row" style={{ gap: 6 }}>
              <label className="f-grow" style={{ minWidth: 180 }}>Search<input name="q" defaultValue={q} placeholder="Company or role" /></label>
              <label className="f-sm">Status<select name="status" defaultValue={status}><option value="">Any</option>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select></label>
              <button className="btn ghost sm">Filter</button>
            </form>
          </header>
          {!rows.length ? <p className="empty">{apps.length ? "No matches." : "No applications logged yet."}</p> : (
            <div className="scroll">
              <table className="stack">
                <thead><tr><th>Applied</th><th>Role</th><th>Company</th><th>Source</th><th>PR</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {rows.map((a) => (
                    <tr key={a.id}>
                      <td style={{ whiteSpace: "nowrap" }}>{fmtDate(a.appliedOn, { month: "short", day: "numeric" })}</td>
                      <td>{a.link ? <a href={a.link} target="_blank" rel="noreferrer">{a.role}</a> : a.role}{a.noc && <span className="muted small"> · NOC {a.noc}</span>}</td>
                      <td>{a.company}</td>
                      <td>{a.source}</td>
                      <td>{a.prEligible ? <span className="tag">PR</span> : ""}</td>
                      <td><StatusSelect id={a.id} value={a.status} /></td>
                      <td><form action={deleteApplication}><input type="hidden" name="id" value={a.id} /><button className="icon" aria-label={`Delete ${a.role} at ${a.company}`}>✕</button></form></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
