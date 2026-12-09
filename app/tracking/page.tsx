import { db } from "@/lib/db";
import { addKeyDate, addWork, deleteKeyDate, deleteWork } from "@/lib/actions";
import { CEC_TARGET, cecHours } from "@/lib/stats";
import { diffDays, fmtDate, todayStr } from "@/lib/time";

export const dynamic = "force-dynamic";

const SUGGESTED = ["PGWP expiry", "Passport expiry", "Language test results expire", "Express Entry profile expires", "Health insurance renewal", "Lease renewal", "GST/HST filing", "Income tax (self-employed) due"];

export default async function Tracking() {
  const today = todayStr();
  const [dates, work] = await Promise.all([
    db.keyDate.findMany({ orderBy: { date: "asc" } }),
    db.workPeriod.findMany({ orderBy: { start: "desc" } }),
  ]);
  const cec = cecHours(work, today);
  const pgwp = dates.find((d) => /pgwp/i.test(d.label));

  return (
    <main className="wrap">
      <div className="pagehead">
        <h1>{pgwp ? `${diffDays(today, pgwp.date)} days left on your PGWP` : "Deadlines and PR hours"}</h1>
        <p className="muted">Countdowns for the dates that matter and your progress toward the 1,560 hours the Canadian Experience Class needs.</p>
      </div>

      <div className="grid two">
        <section className="card">
          <header><h2>Key dates</h2></header>
          {!dates.length && <p className="empty">Start with your PGWP expiry date. Everything else in your PR timeline works back from it.</p>}
          <ul className="list">
            {dates.map((d) => {
              const n = diffDays(today, d.date);
              return (
                <li key={d.id}>
                  <div className="grow">
                    <span className="title">{d.label}</span>
                    <span className="muted small">{fmtDate(d.date, { month: "long", day: "numeric", year: "numeric" })}{d.notes ? ` · ${d.notes}` : ""}</span>
                  </div>
                  <span className={n < 0 ? "muted" : n <= 90 ? "overdue" : ""} style={{ whiteSpace: "nowrap" }}>{n < 0 ? "Passed" : `${n} days`}</span>
                  <form action={deleteKeyDate}><input type="hidden" name="id" value={d.id} /><button className="icon" aria-label={`Delete ${d.label}`}>✕</button></form>
                </li>
              );
            })}
          </ul>
          <form action={addKeyDate} className="row" style={{ marginTop: 12 }}>
            <label className="f-grow">What<input name="label" list="suggested" required /></label>
            <datalist id="suggested">{SUGGESTED.map((s) => <option key={s} value={s} />)}</datalist>
            <label className="f-sm">Date<input type="date" name="date" required /></label>
            <button className="btn">Add</button>
          </form>
        </section>

        <section className="card tint">
          <header><h2>CEC hours</h2><span className="muted small">{cec.pct}%</span></header>
          <p style={{ margin: 0, fontFamily: "var(--head)", fontSize: 36, fontWeight: 600, lineHeight: 1 }}>
            {cec.total.toLocaleString()}<span className="muted" style={{ fontSize: 18 }}> / {CEC_TARGET.toLocaleString()} hours</span>
          </p>
          <div className="meter"><i style={{ width: `${cec.pct}%` }} /></div>
          <p className="small" style={{ margin: 0 }}>
            {cec.remaining === 0 ? "You have enough qualifying hours." : cec.eta ? `At your current pace you reach 1,560 hours around ${fmtDate(cec.eta, { month: "long", day: "numeric", year: "numeric" })}.` : "Add your current job to see when you’ll reach 1,560 hours."}
          </p>
          <p className="muted small">Counts paid TEER 0–3 work in Canada in the last 3 years, up to 30 hours a week. Self-employment (including independent contracting) and work while a full-time student don’t count. Confirm on canada.ca.</p>
        </section>

        <section className="card span2">
          <header><h2>Work history</h2></header>
          {work.length > 0 && (
            <div className="scroll">
              <table className="stack">
                <thead><tr><th>Employer</th><th>Role</th><th>TEER</th><th>Dates</th><th>Hrs/wk</th><th>Counts</th><th></th></tr></thead>
                <tbody>
                  {cec.rows.map((w) => (
                    <tr key={w.id}>
                      <td>{w.employer}</td>
                      <td>{w.role}</td>
                      <td>{w.teer}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{fmtDate(w.start, { month: "short", year: "numeric" })} – {w.end ? fmtDate(w.end, { month: "short", year: "numeric" }) : "now"}</td>
                      <td className="num">{w.hoursPerWeek}</td>
                      <td>{w.qualifies ? <span className="tag okt">{w.hours.toLocaleString()} h</span> : <span className="muted small">{w.selfEmployed ? "Self-employed" : w.student ? "While studying" : "TEER 4–5"}</span>}</td>
                      <td><form action={deleteWork}><input type="hidden" name="id" value={w.id} /><button className="icon" aria-label={`Delete ${w.employer}`}>✕</button></form></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <form action={addWork} className="row" style={{ marginTop: 12 }}>
            <label className="f-grow">Employer<input name="employer" required /></label>
            <label className="f-grow">Role<input name="role" /></label>
            <label className="f-sm">TEER<select name="teer" defaultValue="1">{["0", "1", "2", "3", "4", "5"].map((t) => <option key={t}>{t}</option>)}</select></label>
            <label className="f-sm">Start<input type="date" name="start" required /></label>
            <label className="f-sm">End (blank = current)<input type="date" name="end" /></label>
            <label className="f-sm">Hours / week<input type="number" name="hoursPerWeek" step="0.5" defaultValue={40} /></label>
            <label className="check"><input type="checkbox" name="selfEmployed" /> Self-employed / contractor</label>
            <label className="check"><input type="checkbox" name="student" /> While a full-time student</label>
            <button className="btn">Add</button>
          </form>
        </section>
      </div>
    </main>
  );
}
