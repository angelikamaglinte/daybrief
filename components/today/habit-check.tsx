"use client";
import { useOptimistic, useTransition } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { toggleHabitToday } from "@/lib/hub-actions";

/**
 * The round "done today" button. Fills in right away; the toast has Undo, and tapping it
 * again unticks it, so a mis-tap is one tap to fix.
 */
export function HabitCheck({ id, name, done, locked }: { id: string; name: string; done: boolean; locked?: string }) {
  const [on, setOn] = useOptimistic(done);
  const [, start] = useTransition();
  const flip = () =>
    start(async () => {
      setOn(!on);
      try {
        const r = await toggleHabitToday(id);
        if (!r.ok) return void toast.error(r.message);
        toast.success(r.message, { action: { label: "Undo", onClick: () => flip() } });
      } catch {
        toast.error("That didn't save. Check your connection and try again.");
      }
    });
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={on}
      aria-label={locked ? `${name}: ${locked}` : on ? `${name}: done today. Press to untick` : `${name}: mark done today`}
      aria-disabled={locked ? true : undefined}
      onClick={() => (locked ? toast(locked) : flip())}
      className={cn(
        "relative grid size-7 shrink-0 place-items-center rounded-full border-2 border-muted-foreground/40 transition-all hover:border-brand focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        "before:absolute before:-inset-2 before:content-['']",
        on && "border-brand bg-brand text-neutral-950 motion-safe:scale-105",
        locked && "cursor-default"
      )}
    >
      {on && <Check className="size-4" strokeWidth={3} aria-hidden />}
    </button>
  );
}
