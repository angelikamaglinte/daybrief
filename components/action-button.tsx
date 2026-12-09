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
          const r = await action();
          if (!r.ok) toast.error(r.message);
          else if (!quiet) toast.success(r.message);
        })
      }
    >
      {children}
    </Button>
  );
}
