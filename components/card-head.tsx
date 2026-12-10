import type { LucideIcon } from "lucide-react";
import { CardDescription, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Card heading: title, a short note next to it and an optional small button on the right. */
export function CardHead({ title, desc, action, className }: { icon?: LucideIcon; title: React.ReactNode; desc?: React.ReactNode; action?: React.ReactNode; accent?: boolean; className?: string }) {
  return (
    <div className={cn("flex min-h-7 items-center gap-2 px-(--card-spacing)", className)}>
      <div className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
        <CardTitle>{title}</CardTitle>
        {desc && <CardDescription>{desc}</CardDescription>}
      </div>
      {action}
    </div>
  );
}

export const pill = "inline-flex h-7 shrink-0 items-center gap-1 rounded-md border bg-background px-2.5 text-[12.5px] font-medium text-foreground transition-colors hover:bg-muted";
