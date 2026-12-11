import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowUpRight, Sparkles, Trash2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ActionButton } from "@/components/action-button";
import { Empty, PageShell } from "@/components/page-shell";
import { ResourceForm } from "@/components/resources/resource-form";
import { addStarterResources, deleteResource } from "@/lib/hub-actions";
import { RESOURCE_CATEGORIES, hostOf, sortCategories } from "@/lib/resources";
import { db } from "@/lib/db";
import { getViewer } from "@/lib/viewer";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Resources" };
export const dynamic = "force-dynamic";

// Letter tiles instead of favicons: no request to a third party for every site you keep.
const TILES = ["bg-[#f2541b] text-white", "bg-[#1a1512] text-white dark:bg-white dark:text-neutral-950", "bg-[#ffd9c2] text-[#7a2306]", "bg-[#e8e1d9] text-[#3b2f27]", "bg-[#7a2306] text-white"];
function tile(host: string) {
  let h = 0;
  for (const c of host) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return TILES[h % TILES.length];
}
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export default async function Resources() {
  const viewer = await getViewer();
  if (!viewer) redirect("/signin");
  const all = await db.resource.findMany({ where: { ownerId: viewer.ownerId }, orderBy: [{ createdAt: "asc" }] });
  const categories = sortCategories(all.map((r) => r.category));
  const suggestions = sortCategories([...categories, ...RESOURCE_CATEGORIES]);

  return (
    <PageShell title="Resources" description="Your shortcuts in one place: French practice, developer dashboards, learning sites and the apps you're building.">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <ResourceForm categories={suggestions} />
        {categories.length > 1 && (
          <nav aria-label="Jump to a category" className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
            {categories.map((c) => (
              <a key={c} href={`#${slug(c)}`} className="inline-flex h-7 shrink-0 items-center rounded-md px-2.5 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground">{c}</a>
            ))}
          </nav>
        )}
      </div>

      {!all.length && (
        <Card className="bg-accent/50 ring-brand/20">
          <CardHeader>
            <CardTitle>Start with the usual links</CardTitle>
            <CardDescription>Adds French learning sites, your developer dashboards (Vercel, GitHub, Neon, Supabase), your learning sites (Notion, AlgoMaster, NeetCode, LeetCode) and a Startup apps group. Then add Budget Flow, Job Seeker and your other apps with their links.</CardDescription>
          </CardHeader>
          <CardContent>
            <ActionButton action={addStarterResources} size="lg"><Sparkles /> Add starter links</ActionButton>
          </CardContent>
        </Card>
      )}

      <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
        {categories.map((c) => {
          const items = all.filter((r) => r.category === c);
          return (
            <Card key={c} id={slug(c)} className="scroll-mt-20">
              <div className="flex min-h-7 items-center gap-2 px-(--card-spacing)">
                <h2 className="font-heading flex-1 text-sm font-semibold">{c} <span className="ml-1 font-normal text-muted-foreground">{items.length}</span></h2>
                <ResourceForm categories={suggestions} category={c} />
              </div>
              <CardContent>
                <ul className="grid gap-0.5">
                  {items.map((r) => {
                    const host = hostOf(r.url);
                    return (
                      <li key={r.id} className="group flex min-w-0 items-center gap-1 rounded-lg hover:bg-muted/60">
                        <a href={r.url} target="_blank" rel="noreferrer" className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-1.5 outline-none focus-visible:ring-2 focus-visible:ring-ring">
                          <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-lg font-heading text-sm font-semibold", tile(host))}>{r.title.charAt(0).toLocaleUpperCase()}</span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-1 text-[13.5px] font-medium leading-snug">
                              <span className="truncate">{r.title}</span>
                              <ArrowUpRight className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                              <span className="sr-only">(opens in a new tab)</span>
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">{r.note ? `${host} · ${r.note}` : host}</span>
                          </span>
                        </a>
                        <ResourceForm resource={r} categories={suggestions} />
                        <ActionButton action={deleteResource.bind(null, r.id)} variant="ghost" size="icon-lg" aria-label={`Delete ${r.title}`}><Trash2 className="size-4" /></ActionButton>
                      </li>
                    );
                  })}
                </ul>
              </CardContent>
            </Card>
          );
        })}
      </div>
      {all.length > 0 && !categories.includes("Startup apps") && <Empty>Tip: add a “Startup apps” category for Budget Flow, Job Seeker and the other apps you’re building.</Empty>}
    </PageShell>
  );
}
