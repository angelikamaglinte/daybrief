"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { CalendarCheck, Briefcase, ListTodo, Map, Timer, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";

const LINKS = [
  { href: "/", label: "Today", icon: CalendarCheck },
  { href: "/tasks", label: "Tasks", icon: ListTodo },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/pr", label: "PR", icon: Map },
  { href: "/tracking", label: "Tracking", icon: Timer },
];

function Logo({ compact }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5 font-heading text-lg font-semibold tracking-tight">
      <span aria-hidden className="grid size-9 place-items-center rounded-xl bg-brand text-lg font-bold text-white shadow-[0_6px_16px_-6px_var(--brand)]">D</span>
      <span className={cn(compact ? "sr-only sm:not-sr-only" : "sr-only lg:not-sr-only")}>DayBrief</span>
    </Link>
  );
}

function SignOut({ name }: { name: string | null }) {
  return (
    <Button variant="ghost" size="icon-lg" aria-label={`Sign out${name ? ` ${name}` : ""}`} onClick={() => signOut({ redirectTo: "/signin" })}>
      <LogOut className="size-5" />
    </Button>
  );
}

/** Sidebar on tablets and up; a top bar plus a bottom tab bar on phones. */
export function SiteHeader({ demo, name }: { demo: boolean; name: string | null }) {
  const path = usePathname();
  return (
    <>
      <aside className="sticky top-0 hidden h-dvh shrink-0 flex-col gap-8 px-3 py-6 md:flex md:w-[76px] lg:w-60 lg:px-5">
        <div className="flex justify-center lg:justify-start lg:px-2"><Logo /></div>
        <nav aria-label="Sections" className="grid gap-1.5">
          {LINKS.map(({ href, label, icon: Icon }) => {
            const active = path === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-12 items-center justify-center gap-3 rounded-full text-[15px] font-medium text-muted-foreground transition-colors hover:bg-card hover:text-foreground lg:justify-start lg:px-4",
                  active && "bg-primary text-primary-foreground shadow-sm hover:bg-primary hover:text-primary-foreground"
                )}
              >
                <Icon className="size-5 shrink-0" aria-hidden />
                <span className="sr-only lg:not-sr-only">{label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto flex flex-col items-center gap-1 lg:flex-row lg:px-1">
          <ThemeToggle />
          {!demo && <SignOut name={name} />}
        </div>
      </aside>

      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 bg-background/85 px-4 backdrop-blur md:hidden">
        <Logo compact />
        <div className="flex-1" />
        <ThemeToggle />
        {!demo && <SignOut name={name} />}
      </header>

      <nav aria-label="Sections" className="fixed inset-x-3 bottom-3 z-40 grid grid-cols-5 rounded-full bg-foreground p-1.5 text-background shadow-lg mb-[env(safe-area-inset-bottom)] md:hidden">
        {LINKS.map(({ href, label, icon: Icon }) => {
          const active = path === href;
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}
              className={cn("flex h-14 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] font-medium opacity-80", active && "bg-background text-foreground opacity-100")}>
              <Icon className="size-5" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}

export function DemoBanner() {
  return (
    <div className="mx-4 mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-full bg-card px-4 py-2 text-center text-sm shadow-sm ring-1 ring-black/[0.04] dark:ring-white/[0.06] md:mx-6">
      <span aria-hidden className="size-2 rounded-full bg-brand" />
      You&apos;re exploring a demo with made-up data. Changes are wiped after 24 hours.
      <form action="/demo/exit" method="post">
        <button className="font-semibold underline underline-offset-2">Exit demo</button>
      </form>
    </div>
  );
}
