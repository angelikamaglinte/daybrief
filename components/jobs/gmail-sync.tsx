"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { syncJobs } from "@/lib/actions";

function ago(ms: number | null) {
  if (!ms) return "never";
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

/** Reads new job emails when the page opens, in small batches, and shows progress. */
export function GmailSync({ lastAt: initial, demo, compact }: { lastAt: number | null; demo: boolean; compact?: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [lastAt, setLastAt] = useState(initial);
  const [error, setError] = useState("");
  const running = useRef(false);

  const run = useCallback(async (force: boolean) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    let added = 0, updated = 0;
    try {
      for (let i = 0; i < 200; i++) {
        const r = await syncJobs(force && i === 0);
        if (!r.ok) { setError(r.error); break; }
        added += r.added; updated += r.updated;
        if (r.total) setProgress({ done: r.total - r.remaining, total: r.total });
        if (r.done) { setLastAt(r.lastAt); break; }
      }
      if (added || updated) {
        router.refresh();
        toast.success([added && `${added} new application${added === 1 ? "" : "s"}`, updated && `${updated} update${updated === 1 ? "" : "s"}`].filter(Boolean).join(", ") + " from Gmail");
      } else if (force) toast.success("Up to date with Gmail");
    } catch {
      setError("Couldn’t reach Gmail. Try again in a moment.");
    } finally {
      running.current = false;
      setBusy(false);
      setProgress(null);
    }
  }, [router]);

  useEffect(() => { if (!demo) run(false); }, [demo, run]);

  const label = demo
    ? "Demo data. Signed in, this fills in from your Gmail."
    : busy
      ? progress ? `Reading Gmail… ${progress.done} of ${progress.total} emails` : "Checking Gmail…"
      : error || `Synced from Gmail ${ago(lastAt)}`;

  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-sm", compact ? "" : "rounded-full bg-card px-4 py-2 shadow-sm ring-1 ring-black/[0.04] dark:ring-white/[0.06]")}>
      <span aria-hidden className={cn("size-2 shrink-0 rounded-full", error ? "bg-destructive" : busy ? "animate-pulse bg-brand" : "bg-emerald-500")} />
      <span role="status" aria-live="polite" className={cn(error ? "text-destructive" : "text-muted-foreground")}>{label}</span>
      {!demo && (
        <button type="button" onClick={() => run(true)} disabled={busy}
          className="inline-flex h-8 items-center gap-1.5 rounded-full px-2 font-medium text-foreground hover:bg-muted disabled:opacity-50">
          <RefreshCw className={cn("size-3.5", busy && "animate-spin")} aria-hidden />Sync now
        </button>
      )}
    </div>
  );
}
