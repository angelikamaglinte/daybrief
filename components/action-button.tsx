"use client";
import { useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";

/** Calls a bound server action on click and reports the result. */
export function ActionButton({
  action, children, quiet = false, pendingLabel, ...props
}: { action: () => Promise<ActionResult>; quiet?: boolean; pendingLabel?: string } & Omit<React.ComponentProps<typeof Button>, "action" | "onClick">) {
  const [pending, start] = useTransition();
  return (
    <Button
      {...props}
      disabled={pending || props.disabled}
      aria-busy={pending || undefined}
      onClick={() =>
        start(async () => {
          try {
            const r = await action();
            if (!r.ok) toast.error(r.message);
            else if (!quiet) toast.success(r.message);
          } catch {
            // The request itself failed (a timeout or a network error): say so instead of doing nothing.
            toast.error("That didn't finish. Check your connection and try again.");
          }
        })
      }
    >
      {pending && pendingLabel ? (
        <>
          <Loader2 className="size-3.5 motion-safe:animate-spin" aria-hidden />
          <span role="status">{pendingLabel}</span>
        </>
      ) : children}
    </Button>
  );
}
