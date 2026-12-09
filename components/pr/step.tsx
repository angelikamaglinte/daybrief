"use client";
import { useOptimistic, useTransition } from "react";
import { toast } from "sonner";
import { Checkbox } from "@/components/ui/checkbox";
import { toggleStep } from "@/lib/actions";
import { cn } from "@/lib/utils";

export function Step({ pathwayId, index, text, done }: { pathwayId: string; index: number; text: string; done: boolean }) {
  const [checked, setChecked] = useOptimistic(done);
  const [, start] = useTransition();
  const id = `step-${pathwayId}-${index}`;
  return (
    <li className="flex min-h-9 items-start gap-2.5 py-1">
      <Checkbox
        id={id}
        checked={checked}
        className="mt-0.5 size-5"
        onCheckedChange={() => start(async () => {
          setChecked(!checked);
          const r = await toggleStep(pathwayId, index);
          if (!r.ok) toast.error(r.message);
        })}
      />
      <label htmlFor={id} className={cn("text-sm leading-snug", checked && "text-muted-foreground line-through")}>{text}</label>
    </li>
  );
}
