import { db } from "@/lib/db";
import { addStarterReminders, addTask, deleteTask, toggleTask, updateTask } from "@/lib/actions";
import { relDay, todayStr } from "@/lib/time";

export const dynamic = "force-dynamic";

const CATEGORIES = ["Personal", "Work", "Invoice", "Timesheet", "Job search", "PR", "Health", "Money"];
const REPEATS = [["none", "Doesn't repeat"], ["weekly", "Weekly"], ["biweekly", "Every 2 weeks"], ["monthly", "Monthly"]];

export default async function Tasks({ searchParams }: { searchParams: Promise<{ c?: string; show?: string }> }) {
  const { c, show } = await searchParams;
  const today = todayStr();
  const all = await db.task.findMany({ orderBy: [{ done: "asc" }, { due: "asc" }, { createdAt: "desc" }] });
  const filtered = all.filter((t) => (!c || t.category === c) && (show === "done" ? t.done : !t.done));
  const groups = [
    { label: "Overdue", items: filtered.filter((t) => !t.done && t.due && t.due < today) },
    { label: "Today", items: filtered.filter((t) => !t.done && t.due === today) },
    { label: "Upcoming", items: filtered.filter((t) => !t.done && t.due && t.due > today) },
    { label: "No date", items: filtered.filter((t) => !t.done && !t.due) },
    { label: "Completed", items: filtered.filter((t) => t.done) },
  ].filter((g) => g.items.length);
  const hasRecurring = all.some((t) => t.repeat !== "none");

  return (
    <main className="wrap">
      <div className="pagehead">
        <h1>Tasks</h1>
        <p className="muted">Reminders, invoices, timesheets and to-dos. Repeating tasks jump to their next date when you tick them.</p>
      </div>

      <div className="grid two" style={{ paddingBottom: 0 }}>
        <section className="card span2">
          <form action={addTask} className="row">
            <label className="f-grow">What needs doing<input name="title" required placeholder="e.g. Send invoice to Acme for November" /></label>
            <label className="f-sm">Category<select name="category">{CATEGORIES.map((x) => <option key={x}>{x}</option>)}</select></label>
            <label className="f-sm">Due<input type="date" name="due" defaultValue={today} /></label>
            <label className="f-sm">Repeat<select name="repeat">{REPEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            <button className="btn">Add</button>
          </form>
        </section>
      </div>

      {!hasRecurring && (
        <section className="card tint" style={{ marginTop: 16 }}>
          <h2>Set up your contractor reminders</h2>
          <p className="muted" style={{ margin: "6px 0 12px" }}>Adds a weekly “Submit timesheet on QuickBooks” every Friday and a monthly invoice reminder per project.</p>
          <form action={addStarterReminders} className="row">
            <label className="f-grow">Projects or clients (comma-separated)<input name="projects" placeholder="Client A, Client B" /></label>
            <label className="f-sm">Invoice day of month<input type="number" name="invoiceDay" min={1} max={28} defaultValue={1} /></label>
            <button className="btn">Add reminders</button>
          </form>
        </section>
      )}

      <nav className="periods" aria-label="Filter" style={{ marginTop: 20 }}>
        <a href="/tasks" aria-current={!c && show !== "done" ? "true" : undefined} style={{ color: "var(--cobalt)" }}><span>All open</span></a>
        {CATEGORIES.map((x) => (
          <a key={x} href={`/tasks?c=${encodeURIComponent(x)}`} aria-current={c === x ? "true" : undefined} style={{ color: "var(--cobalt)" }}><span>{x}</span></a>
        ))}
        <a href="/tasks?show=done" aria-current={show === "done" ? "true" : undefined} style={{ color: "var(--cobalt)" }}><span>Completed</span></a>
      </nav>

      <div style={{ paddingBottom: 48 }}>
        {!groups.length && <p className="empty">Nothing here. Add a task above.</p>}
        {groups.map((g) => (
          <section key={g.label} className="card" style={{ marginBottom: 16 }}>
            <header><h2 className={g.label === "Overdue" ? "overdue" : ""}>{g.label}</h2><span className="muted small">{g.items.length}</span></header>
            <ul className="list">
              {g.items.map((t) => (
                <li key={t.id} className={t.done ? "done" : ""}>
                  <form action={toggleTask}>
                    <input type="hidden" name="id" value={t.id} />
                    <button className={`tick ${t.done ? "on" : ""}`} aria-label={t.done ? `Reopen ${t.title}` : `Complete ${t.title}`}>{t.done ? "✓" : ""}</button>
                  </form>
                  <div className="grow">
                    <span className="title">{t.title}</span>
                    <span className={`small ${!t.done && t.due && t.due < today ? "overdue" : "muted"}`}>
                      {t.due ? relDay(t.due, today) : "No date"} · {t.category}
                      {t.repeat !== "none" ? ` · repeats ${t.repeat}` : ""}
                      {t.lastDone ? ` · last done ${relDay(t.lastDone, today).toLowerCase()}` : ""}
                    </span>
                    {t.notes && <div className="muted small">{t.notes}</div>}
                    <details>
                      <summary className="small">Edit</summary>
                      <form action={updateTask} className="row">
                        <input type="hidden" name="id" value={t.id} />
                        <label className="f-grow">Title<input name="title" defaultValue={t.title} required /></label>
                        <label className="f-sm">Category<select name="category" defaultValue={t.category}>{CATEGORIES.map((x) => <option key={x}>{x}</option>)}</select></label>
                        <label className="f-sm">Due<input type="date" name="due" defaultValue={t.due ?? ""} /></label>
                        <label className="f-sm">Repeat<select name="repeat" defaultValue={t.repeat}>{REPEATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                        <label className="f-grow">Notes<input name="notes" defaultValue={t.notes ?? ""} /></label>
                        <button className="btn sm">Save</button>
                      </form>
                    </details>
                  </div>
                  <form action={deleteTask}><input type="hidden" name="id" value={t.id} /><button className="icon" aria-label={`Delete ${t.title}`}>✕</button></form>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
