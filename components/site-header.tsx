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

export function SiteHeader({ demo, name }: { demo: boolean; name: string | null }) {
  const path = usePathname();
  return (
    <>
    <header className="sticky top-0 z-40 border-b bg-background/90 backdrop-blur supports-[backdrop-filter]:bg-background/75">
      {demo && (
        <div className="bg-primary px-4 py-2 text-center text-sm text-primary-foreground">
          You&apos;re exploring a demo with made-up data. Changes are wiped after 24 hours.{" "}
          <form action="/demo/exit" method="post" className="inline">
            <button className="font-semibold underline underline-offset-2">Exit demo</button>
          </form>
        </div>
      )}
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-4">
        <Link href="/" className="mr-2 flex items-center gap-2 font-heading text-lg font-bold">
          <span aria-hidden className="grid size-7 place-items-center rounded-md bg-primary text-primary-foreground">D</span>
          <span className="sr-only sm:not-sr-only">DayBrief</span>
        </Link>
        <nav aria-label="Sections" className="-mx-1 hidden flex-1 gap-1 md:flex">
          {LINKS.map(({ href, label, icon: Icon }) => {
            const active = path === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-10 shrink-0 items-center gap-2 rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground",
                  active && "bg-accent text-accent-foreground"
                )}
              >
                <Icon className="size-4" aria-hidden />
                {label}
              </Link>
            );
          })}
        </nav>
        <div className="flex-1 md:hidden" />
        <ThemeToggle />
        {!demo && (
          <Button variant="ghost" size="icon-lg" aria-label={`Sign out${name ? ` ${name}` : ""}`} onClick={() => signOut({ redirectTo: "/signin" })}>
            <LogOut className="size-5" />
          </Button>
        )}
      </div>
    </header>
    {/* Phones: app-style tab bar at the bottom of the screen. */}
      <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        {LINKS.map(({ href, label, icon: Icon }) => {
          const active = path === href;
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}
              className={cn("flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground", active && "text-primary")}>
              <Icon className="size-5" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
