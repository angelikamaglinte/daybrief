import { db } from "@/lib/db";
import { addPathway, addRole, addStarterPathways, deleteNote, deletePathway, deleteRole, toggleStep, updatePathway } from "@/lib/actions";
import { AGENT_EXPORT_PROMPT } from "@/lib/starters";
import { groqEnabled } from "@/lib/groq";
import { fmtDate, todayStr } from "@/lib/time";
import CopyButton from "@/components/CopyButton";
import ImportBox from "@/components/ImportBox";

export const dynamic = "force-dynamic";
const PATH_STATUS = ["Researching", "Eligible", "Preparing", "Submitted", "Not eligible"];

export default async function PR() {
  const [roles, pathways, notes, apps] = await Promise.all([
    db.prRole.findMany({ orderBy: { createdAt: "asc" } }),
    db.prPathway.findMany({ orderBy: { createdAt: "asc" } }),
    db.prNote.findMany({ orderBy: { createdAt: "desc" } }),
    db.jobApplication.findMany({ where: { prEligible: true } }),
  ]);
  const today = todayStr();

  return (
    <main className="wrap">
      <div className="pagehead">
        <h1>PR goals</h1>
        <p className="muted">Roles that count toward PR, the pathways open to you as a PGWP holder and Bow Valley College graduate in Alberta, and your next steps.</p>
      </div>

      <div className="grid two">
        <section className="card">
          <header><h2>Roles that count</h2><span className="muted small">{apps.length} PR-eligible applications logged</span></header>
          {!roles.length && <p className="empty">No target roles yet. Import from your PR agent or add one.</p>}
          <ul className="list">
            {roles.map((r) => {
              const applied = apps.filter((a) => (r.noc && a.noc === r.noc) || a.role.toLowerCase().includes(r.title.toLowerCase())).length;
              return (
                <li key={r.id}>
                  <div className="grow">
                    <span className="title">{r.title}{r.teer && <span className="tag">TEER {r.teer}</span>}</span>
                    <span className="muted small">{r.noc ? `NOC ${r.noc}` : "NOC not set"} · {applied} applied</span>
                    {r.notes && <div className="muted small">{r.notes}</div>}
                  </div>
                  <form action={deleteRole}><input type="hidden" name="id" value={r.id} /><button className="icon" aria-label={`Remove ${r.title}`}>✕</button></form>
                </li>
              );
            })}
          </ul>
          <details style={{ marginTop: 8 }}>
            <summary>Add a role</summary>
            <form action={addRole} className="row">
              <label className="f-grow">Job title<input name="title" required /></label>
              <label className="f-sm">NOC<input name="noc" inputMode="numeric" /></label>
              <label className="f-sm">TEER<select name="teer"><option value="">–</option>{["0", "1", "2", "3", "4", "5"].map((t) => <option key={t}>{t}</option>)}</select></label>
              <label className="f-grow">Notes<input name="notes" /></label>
              <button className="btn sm">Add</button>
            </form>
          </details>
        </section>

        <section className="card tint">
          <header><h2>Import from your PR agent</h2></header>
          <p className="small" style={{ marginTop: 0 }}>Give your agent this prompt, then paste its answer below.</p>
          <pre className="prompt">{AGENT_EXPORT_PROMPT}</pre>
          <CopyButton text={AGENT_EXPORT_PROMPT} label="Copy prompt" />
          <div style={{ marginTop: 14 }}><ImportBox groq={groqEnabled()} /></div>
        </section>

        <section className="card span2">
          <header>
            <h2>Pathways</h2>
            {pathways.length === 0 && <form action={addStarterPathways}><button className="btn sm">Add starter pathways</button></form>}
          </header>
          <p className="muted small" style={{ marginTop: 0 }}>Starting points only. Rules, draws and caps change often: confirm current requirements on canada.ca and alberta.ca, or with a licensed consultant (RCIC).</p>
          {!pathways.length && <p className="empty">No pathways yet. Add the starter set (CEC and Alberta AAIP streams) or import yours.</p>}
          <div className="grid two" style={{ padding: 0 }}>
            {pathways.map((p) => {
              const steps = (p.steps ?? "").split("\n").filter((l) => l.trim());
              const done = steps.filter((l) => l.startsWith("[x] ")).length;
              return (
                <article key={p.id} className="card">
                  <header>
                    <h3>{p.name}</h3>
                    <span className={`tag ${p.status === "Eligible" || p.status === "Submitted" ? "okt" : ""}`}>{p.status}</span>
                  </header>
                  {p.summary && <p className="small" style={{ marginTop: 0 }}>{p.summary}</p>}
                  {steps.length > 0 && (
                    <>
                      <div className="muted small">{done} of {steps.length} steps done</div>
                      <ul className="steps">
                        {(p.steps ?? "").split("\n").map((l, i) => l.trim() ? (
                          <li key={i} className={l.startsWith("[x] ") ? "on" : ""}>
                            <form action={toggleStep}>
                              <input type="hidden" name="id" value={p.id} /><input type="hidden" name="i" value={i} />
                              <button className="stepbtn"><span className="box">{l.startsWith("[x] ") ? "✓" : ""}</span><span>{l.replace(/^\[x\] /, "")}</span></button>
                            </form>
                          </li>
                        ) : null)}
                      </ul>
                    </>
                  )}
                  {p.link?.startsWith("https://") && <a className="small" href={p.link} target="_blank" rel="noreferrer">Official page</a>}
                  <details>
                    <summary className="small">Edit</summary>
                    <form action={updatePathway} className="stackf">
                      <input type="hidden" name="id" value={p.id} />
                      <label>Status<select name="status" defaultValue={p.status}>{PATH_STATUS.map((x) => <option key={x}>{x}</option>)}</select></label>
                      <label>Summary<textarea name="summary" defaultValue={p.summary ?? ""} /></label>
                      <label>Steps (one per line; “[x] ” marks done)<textarea name="steps" defaultValue={p.steps ?? ""} /></label>
                      <div style={{ display: "flex", gap: 8 }}>
                        <button className="btn sm">Save</button>
                      </div>
                    </form>
                    <form action={deletePathway} style={{ marginTop: 8 }}><input type="hidden" name="id" value={p.id} /><button className="btn ghost sm">Delete pathway</button></form>
                  </details>
                </article>
              );
            })}
          </div>
          <details style={{ marginTop: 12 }}>
            <summary>Add a pathway</summary>
            <form action={addPathway} className="stackf">
              <label>Name<input name="name" required /></label>
              <label>Summary<textarea name="summary" /></label>
              <label>Steps (one per line)<textarea name="steps" /></label>
              <label>Official link<input name="link" type="url" placeholder="https://" /></label>
              <button className="btn sm" style={{ justifySelf: "start" }}>Add</button>
            </form>
          </details>
        </section>

        {notes.length > 0 && (
          <section className="card span2">
            <header><h2>Notes</h2></header>
            <ul className="list">
              {notes.map((n) => (
                <li key={n.id}>
                  <div className="grow">
                    <span className="title">{n.title}</span>
                    <span className="muted small">{fmtDate(todayStr(n.createdAt), { month: "short", day: "numeric", year: "numeric" })}</span>
                    <p className="summary small">{n.body}</p>
                  </div>
                  <form action={deleteNote}><input type="hidden" name="id" value={n.id} /><button className="icon" aria-label={`Delete note ${n.title}`}>✕</button></form>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
      <p className="muted small" style={{ paddingBottom: 32 }}>Updated {fmtDate(today, { month: "long", day: "numeric" })}.</p>
    </main>
  );
}
