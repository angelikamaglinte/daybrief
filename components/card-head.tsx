import type { LucideIcon } from "lucide-react";
import { CardDescription, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

/** Card heading with an icon tile, title, subtitle and an optional pill link on the right. */
export function CardHead({ icon: Icon, title, desc, action, accent }: { icon: LucideIcon; title: React.ReactNode; desc?: React.ReactNode; action?: React.ReactNode; accent?: boolean }) {
  return (
    <div className="flex items-start gap-3 px-(--card-spacing)">
      <span aria-hidden className={cn("grid size-10 shrink-0 place-items-center rounded-xl bg-foreground text-background", accent && "bg-brand text-white")}><Icon className="size-5" /></span>
      <div className="min-w-0 flex-1">
        <CardTitle className="text-[17px]">{title}</CardTitle>
        {desc && <CardDescription>{desc}</CardDescription>}
      </div>
      {action}
    </div>
  );
}

export const pill = "inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-muted px-3 text-sm font-medium text-foreground transition-colors hover:bg-foreground hover:text-background";
