import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageShell } from "@/components/page-shell";
import { PromptForm } from "@/components/prompts/prompt-form";
import { PromptList } from "@/components/prompts/prompt-list";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/viewer";

export const metadata: Metadata = { title: "Prompts" };
export const dynamic = "force-dynamic";

const SUGGESTED = ["Job search", "Resume", "French", "Java", "DSA", "Coding", "Writing"];

export default async function Prompts() {
  const viewer = await getViewer();
  if (!viewer) redirect("/signin");
  const rows = await db.prompt.findMany({ where: { ownerId: viewer.ownerId }, orderBy: { updatedAt: "desc" } });
  const prompts = rows.map((p) => ({ id: p.id, title: p.title, category: p.category, body: p.body, updatedAt: p.updatedAt.toISOString() }));
  const used = [...new Set(prompts.map((p) => p.category))].sort();
  const suggestions = [...new Set([...used, ...SUGGESTED])];

  return (
    <PageShell title="Prompts" description="The ChatGPT prompts you reuse, ready to copy or open in a new chat.">
      <div className="mb-3"><PromptForm categories={suggestions} /></div>
      {prompts.length ? (
        <PromptList prompts={prompts} categories={used} />
      ) : (
        <Card className="bg-accent/50 ring-brand/20">
          <CardHeader>
            <CardTitle>No prompts yet</CardTitle>
            <CardDescription>Save the prompts you keep retyping: resume tailoring, cover letters, French practice, explaining a LeetCode solution. Short ones get an “Open in ChatGPT” button that starts a chat with the prompt filled in.</CardDescription>
          </CardHeader>
        </Card>
      )}
    </PageShell>
  );
}
