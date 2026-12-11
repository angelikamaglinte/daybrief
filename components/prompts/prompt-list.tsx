"use client";
import { useMemo, useState } from "react";
import { ArrowUpRight, Search, Trash2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TextInput } from "@/components/form-controls";
import { ActionButton } from "@/components/action-button";
import { CopyButton } from "@/components/pr/copy-button";
import { deletePrompt } from "@/lib/hub-actions";
import { cn } from "@/lib/utils";
import { PromptForm, type PromptItem } from "./prompt-form";

// ChatGPT opens a new chat with ?q= filled in. Long prompts don't fit in a link: copy those.
const CHATGPT_MAX = 1800;

export function PromptList({ prompts, categories }: { prompts: PromptItem[]; categories: string[] }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  const shown = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return prompts.filter((p) => (!cat || p.category === cat) && words.every((w) => `${p.title} ${p.category} ${p.body}`.toLowerCase().includes(w)));
  }, [prompts, q, cat]);

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <TextInput type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search prompts" aria-label="Search prompts" className="pl-8" />
        </div>
        {categories.length > 1 && (
          <div role="group" aria-label="Filter by category" className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
            {[null, ...categories].map((c) => (
              <button key={c ?? "all"} type="button" aria-pressed={cat === c} onClick={() => setCat(c)}
                className={cn("inline-flex h-7 shrink-0 items-center rounded-md px-2.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground", cat === c && "bg-muted text-foreground")}>
                {c ?? "All"}
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="sr-only" role="status">{shown.length} prompt{shown.length === 1 ? "" : "s"} shown</p>
      {!shown.length && <p className="text-sm text-muted-foreground">No prompts match.</p>}
      <ul className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((p) => (
          <li key={p.id}>
            <Card className="h-full">
              <div className="flex items-start gap-1 px-(--card-spacing)">
                <div className="min-w-0 flex-1">
                  <h2 className="font-heading text-sm font-semibold leading-snug">{p.title}</h2>
                  <Badge variant="secondary" className="mt-1">{p.category}</Badge>
                </div>
                <PromptForm prompt={p} categories={categories} />
                <ActionButton action={deletePrompt.bind(null, p.id)} variant="ghost" size="icon-lg" aria-label={`Delete ${p.title}`}><Trash2 className="size-4" /></ActionButton>
              </div>
              <CardContent className="grid flex-1 content-between gap-3">
                {p.body.length > 240 || p.body.split("\n").length > 5 ? (
                  <details className="group">
                    <summary className="cursor-pointer list-none rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
                      <p className="line-clamp-5 whitespace-pre-wrap text-[13px] leading-relaxed text-muted-foreground group-open:hidden">{p.body}</p>
                      <span className="mt-1 inline-block text-xs font-medium text-foreground underline-offset-2 hover:underline">
                        <span className="group-open:hidden">Show all</span><span className="hidden group-open:inline">Show less</span>
                      </span>
                    </summary>
                    <p className="mt-1 whitespace-pre-wrap text-[13px] leading-relaxed">{p.body}</p>
                  </details>
                ) : (
                  <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-muted-foreground">{p.body}</p>
                )}
                <div className="flex flex-wrap gap-2">
                  <CopyButton text={p.body} label="Copy prompt" />
                  {p.body.length <= CHATGPT_MAX && (
                    <a href={`https://chatgpt.com/?q=${encodeURIComponent(p.body)}`} target="_blank" rel="noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border bg-background px-3 text-sm font-medium transition-colors hover:bg-muted md:h-8">
                      Open in ChatGPT<ArrowUpRight className="size-3.5" aria-hidden /><span className="sr-only">(opens in a new tab)</span>
                    </a>
                  )}
                </div>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
