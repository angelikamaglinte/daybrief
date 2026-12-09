import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ExternalLink, Trash2 } from "lucide-react";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ActionButton } from "@/components/action-button";
import { Choice, TextArea, TextInput } from "@/components/form-controls";
import { Field } from "@/components/field";
import { Empty, PageShell } from "@/components/page-shell";
import { CopyButton } from "@/components/pr/copy-button";
import { Step } from "@/components/pr/step";
import { PathwayEdit } from "@/components/pr/pathway-edit";
import { addPathway, addRole, addStarterPathways, deleteNote, deleteRole, importPr } from "@/lib/actions";
import { db } from "@/lib/db";
import { groqEnabled } from "@/lib/groq";
import { AGENT_EXPORT_PROMPT } from "@/lib/starters";
import { fmtDate, todayStr } from "@/lib/time";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "PR goals" };
export const dynamic = "force-dynamic";

export default async function PR() {
  const viewer = await getViewer();
  if (!viewer) redirect("/signin");
  const where = { ownerId: viewer.ownerId };
  const [roles, pathways, notes, apps] = await Promise.all([
    db.prRole.findMany({ where, orderBy: { createdAt: "asc" } }),
    db.prPathway.findMany({ where, orderBy: { createdAt: "asc" } }),
    db.prNote.findMany({ where, orderBy: { createdAt: "desc" } }),
    db.jobApplication.findMany({ where: { ...where, prEligible: true }, select: { role: true, noc: true } }),
  ]);
  const smartImport = groqEnabled() && !viewer.demo;

  return (
    <PageShell title="PR goals" description="Roles that count toward permanent residence, the pathways open to a PGWP holder in Alberta, and your next steps.">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Roles that count</CardTitle>
            <CardDescription>{apps.length} PR-eligible applications logged</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {!roles.length && <Empty>No target roles yet. Import them from your PR agent or add one below.</Empty>}
            <ul className="divide-y">
              {roles.map((r) => {
                const applied = apps.filter((a) => (r.noc && a.noc === r.noc) || a.role.toLowerCase().includes(r.title.toLowerCase())).length;
                return (
                  <li key={r.id} className="flex items-start gap-3 py-2.5 first:pt-0">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium leading-snug">{r.title}{r.teer && <Badge variant="secondary" className="ml-2">TEER {r.teer}</Badge>}</p>
                      <p className="text-sm text-muted-foreground">{r.noc ? `NOC ${r.noc}` : "NOC not set"} · {applied} applied</p>
                      {r.notes && <p className="text-sm text-muted-foreground">{r.notes}</p>}
                    </div>
                    <ActionButton action={deleteRole.bind(null, r.id)} variant="ghost" size="icon-lg" aria-label={`Remove ${r.title}`}><Trash2 className="size-4" /></ActionButton>
                  </li>
                );
              })}
            </ul>
            <ActionForm action={addRole} className="grid gap-3 border-t pt-4 sm:grid-cols-[1fr_6rem_6rem]">
              <Field label="Job title" htmlFor="r-title"><TextInput id="r-title" name="title" required /></Field>
              <Field label="NOC" htmlFor="r-noc"><TextInput id="r-noc" name="noc" inputMode="numeric" /></Field>
              <Field label="TEER" htmlFor="r-teer"><Choice id="r-teer" name="teer" options={["-", "0", "1", "2", "3", "4", "5"]} /></Field>
              <Field label="Notes (optional)" htmlFor="r-notes" className="sm:col-span-2"><TextInput id="r-notes" name="notes" /></Field>
              <SubmitButton variant="outline" className="self-end">Add role</SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>

        <Card className="border-primary/20 bg-accent/60">
          <CardHeader>
            <CardTitle className="text-lg">Import from your PR agent</CardTitle>
            <CardDescription>Give your agent this prompt, then paste its answer below.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            <pre tabIndex={0} aria-label="Prompt to give your PR agent" className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-background p-3 text-xs leading-relaxed">{AGENT_EXPORT_PROMPT}</pre>
            <CopyButton text={AGENT_EXPORT_PROMPT} label="Copy prompt" />
            <ActionForm action={importPr} className="grid gap-3">
              <Field label="Paste your agent's export" htmlFor="imp"><TextArea id="imp" name="text" placeholder='{"roles": [...], "pathways": [...]}' className="bg-background font-mono text-xs" /></Field>
              <p className="text-sm text-muted-foreground">JSON in the format above becomes roles, pathways, key dates and notes. {smartImport ? "Plain text is organized by AI first." : "Plain text is saved as a note."}</p>
              <SubmitButton>Import</SubmitButton>
            </ActionForm>
          </CardContent>
        </Card>

        <section className="grid gap-4 lg:col-span-2" aria-labelledby="pathways">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="pathways" className="text-2xl font-semibold">Pathways</h2>
            {pathways.length < 4 && <ActionButton action={addStarterPathways} variant="outline" size="lg">Add starter pathways</ActionButton>}
          </div>
          <Alert><AlertDescription>Starting points only. Rules, draws and caps change often: confirm current requirements on canada.ca and alberta.ca, or with a licensed consultant (RCIC).</AlertDescription></Alert>
          {!pathways.length && <Empty>No pathways yet. Add the starter set (CEC and Alberta AAIP streams) or import yours.</Empty>}
          <div className="grid items-start gap-4 md:grid-cols-2">
            {pathways.map((p) => {
              const lines = (p.steps ?? "").split("\n");
              const steps = lines.map((l, i) => ({ i, done: l.startsWith("[x] "), text: l.replace(/^\[x\] /, "") })).filter((x) => x.text.trim());
              const done = steps.filter((x) => x.done).length;
              return (
                <Card key={p.id}>
                  <CardHeader>
                    <CardTitle className="leading-snug">{p.name}</CardTitle>
                    <CardDescription className="flex flex-wrap items-center gap-2">
                      <Badge variant={p.status === "Eligible" || p.status === "Submitted" ? "default" : "secondary"}>{p.status}</Badge>
                      {steps.length > 0 && <span>{done} of {steps.length} steps done</span>}
                    </CardDescription>
                    <CardAction><PathwayEdit p={p} /></CardAction>
                  </CardHeader>
                  <CardContent className="grid gap-3">
                    {p.summary && <p className="text-sm leading-relaxed">{p.summary}</p>}
                    {steps.length > 0 && <ul aria-label={`Steps for ${p.name}`}>{steps.map((x) => <Step key={x.i} pathwayId={p.id} index={x.i} text={x.text} done={x.done} />)}</ul>}
                    {p.link && <a href={p.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-medium text-brand-ink hover:underline">Official page<ExternalLink className="size-3.5" aria-hidden /></a>}
                  </CardContent>
                </Card>
              );
            })}
          </div>
          <Card>
            <CardHeader><CardTitle className="text-lg">Add a pathway</CardTitle></CardHeader>
            <CardContent>
              <ActionForm action={addPathway} className="grid gap-3 md:grid-cols-2">
                <Field label="Name" htmlFor="p-name"><TextInput id="p-name" name="name" required /></Field>
                <Field label="Official link (optional)" htmlFor="p-link"><TextInput id="p-link" name="link" type="url" placeholder="https://" /></Field>
                <Field label="Summary" htmlFor="p-sum"><TextArea id="p-sum" name="summary" /></Field>
                <Field label="Steps (one per line)" htmlFor="p-steps"><TextArea id="p-steps" name="steps" /></Field>
                <SubmitButton variant="outline" className="md:w-fit">Add pathway</SubmitButton>
              </ActionForm>
            </CardContent>
          </Card>
        </section>

        {notes.length > 0 && (
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle className="text-lg">Notes</CardTitle></CardHeader>
            <CardContent>
              <ul className="divide-y">
                {notes.map((n) => (
                  <li key={n.id} className="flex items-start gap-3 py-3 first:pt-0">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{n.title}</p>
                      <p className="text-sm text-muted-foreground">{fmtDate(todayStr(n.createdAt), { month: "short", day: "numeric", year: "numeric" })}</p>
                      <p className="mt-1 whitespace-pre-wrap text-sm">{n.body}</p>
                    </div>
                    <ActionButton action={deleteNote.bind(null, n.id)} variant="ghost" size="icon-lg" aria-label={`Delete note ${n.title}`}><Trash2 className="size-4" /></ActionButton>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </div>
    </PageShell>
  );
}
