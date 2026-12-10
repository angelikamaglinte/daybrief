"use client";
import { useOptimistic, useTransition } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { toggleTask } from "@/lib/actions";

/** Round checkbox that completes a task right away (optimistic), then confirms with the server. */
export function TaskCheck({ id, title, done }: { id: string; title: string; done: boolean }) {
  const [optimistic, setOptimistic] = useOptimistic(done);
  const [, start] = useTransition();
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={optimistic}
      aria-label={title}
      onClick={() =>
        start(async () => {
          setOptimistic(!optimistic);
          const r = await toggleTask(id);
          if (r.ok) toast.success(r.message);
          else toast.error(r.message);
        })
      }
      className={cn(
        "mt-px grid size-[18px] shrink-0 place-items-center rounded-full border-[1.5px] border-muted-foreground/60 hover:border-primary transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        "relative before:absolute before:-inset-3 before:content-['']",
        optimistic && "border-primary bg-primary text-primary-foreground"
      )}
    >
      {optimistic && <Check className="size-3" strokeWidth={3} aria-hidden />}
    </button>
  );
}
