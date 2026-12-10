import Link from "next/link";
import { cn } from "@/lib/utils";

/** Small segmented links: Applications | Leads. */
export function SegmentTabs({ label, items }: { label: string; items: { href: string; label: React.ReactNode; current: boolean }[] }) {
  return (
    <nav aria-label={label} className="inline-flex gap-0.5 rounded-lg bg-muted p-0.5">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={i.current ? "page" : undefined}
          className={cn(
            "inline-flex h-7 items-center gap-1 rounded-md px-2.5 text-[13px] font-medium text-muted-foreground transition-colors hover:text-foreground",
            i.current && "bg-background text-foreground shadow-[0_0_0_1px_var(--border)]"
          )}
        >
          {i.label}
        </Link>
      ))}
    </nav>
  );
}
