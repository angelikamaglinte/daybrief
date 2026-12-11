"use client";
import { useOptimistic, useTransition } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { toggleTopic } from "@/lib/hub-actions";

/** Strike a topic through, or bring it back. Updates right away, then confirms with the server. */
export function TopicCheck({ id, title, done, className }: { id: string; title: string; done: boolean; className?: string }) {
  const [on, setOn] = useOptimistic(done);
  const [, start] = useTransition();
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={on ? `${title}: done, press to bring it back` : `Strike through ${title}`}
      onClick={() =>
        start(async () => {
          setOn(!on);
          try {
            const r = await toggleTopic(id);
            if (r.ok) toast.success(r.message);
            else toast.error(r.message);
          } catch {
            toast.error("That didn't save. Check your connection and try again.");
          }
        })
      }
      className={cn(
        "relative grid size-[18px] shrink-0 place-items-center rounded-[5px] border-[1.5px] border-muted-foreground/60 transition-colors hover:border-brand focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        "before:absolute before:-inset-3 before:content-['']",
        on && "border-brand bg-brand text-neutral-950",
        className
      )}
    >
      {on && <Check className="size-3" strokeWidth={3} aria-hidden />}
    </button>
  );
}
