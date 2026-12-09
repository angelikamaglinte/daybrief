"use client";
import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions";

type ServerAction = (prev: unknown, f: FormData) => Promise<ActionResult>;

/** A form bound to a server action: shows a toast with the result and clears itself on success. */
export function ActionForm({
  action, children, className, reset = true, onDone,
}: { action: ServerAction; children: React.ReactNode; className?: string; reset?: boolean; onDone?: () => void }) {
  // Toast from the action itself, not an effect: a successful save can remove this form
  // (a logged Gmail suggestion disappears), and the message must still show.
  const [state, formAction] = useActionState(async (prev: unknown, f: FormData) => {
    const r = await action(prev, f);
    if (r.ok) toast.success(r.message);
    else toast.error(r.message);
    return r;
  }, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state?.ok) return;
    if (reset) ref.current?.reset();
    onDone?.();
  }, [state, reset, onDone]);
  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
    </form>
  );
}

export function SubmitButton({ children, ...props }: React.ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={pending} {...props} className={cn("h-11 px-4", props.className)}>
      {pending && <Loader2 className="animate-spin" aria-hidden />}
      {children}
    </Button>
  );
}
