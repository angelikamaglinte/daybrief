"use client";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ActionResult } from "@/lib/actions";

/** Calls a bound server action on click and reports the result. */
export function ActionButton({
  action, children, quiet = false, ...props
}: { action: () => Promise<ActionResult>; quiet?: boolean } & Omit<React.ComponentProps<typeof Button>, "action" | "onClick">) {
  const [pending, start] = useTransition();
  return (
    <Button
      {...props}
      disabled={pending || props.disabled}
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
      {children}
    </Button>
  );
}
