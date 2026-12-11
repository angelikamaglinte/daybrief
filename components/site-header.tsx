"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import { useTheme } from "next-themes";
import { DropdownMenu as Menu } from "radix-ui";
import { BookOpenCheck, Bookmark, Briefcase, CalendarCheck, CalendarClock, Ellipsis, ListTodo, LogOut, Map, MessageSquareText, Monitor, Moon, PanelLeft, Sun, Timer } from "lucide-react";
import { cn } from "@/lib/utils";
import { SIDEBAR_COOKIE, type SidebarMode } from "@/lib/sidebar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const LINKS = [
  { href: "/", label: "Today", icon: CalendarCheck },
  { href: "/tasks", label: "Tasks", icon: ListTodo },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/routines", label: "Routines", icon: CalendarClock },
  { href: "/pr", label: "PR", icon: Map },
  { href: "/tracking", label: "Tracking", icon: Timer },
  { href: "/topics", label: "Topics", icon: BookOpenCheck },
  { href: "/resources", label: "Resources", icon: Bookmark },
  { href: "/prompts", label: "Prompts", icon: MessageSquareText },
];
// Phones have room for four tabs plus "More".
const PHONE_TABS = ["/", "/tasks", "/jobs", "/resources"];


/**
 * Whether labels show. `null` means the person hasn't picked a mode yet: then the sidebar is
 * collapsed on tablets and expanded on laptops, decided in CSS so nothing jumps on load.
 */
type Show = boolean | "auto";
const label = (show: Show) => (show === "auto" ? "sr-only lg:not-sr-only lg:truncate" : show ? "truncate" : "sr-only");

const ITEM = "flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-[13.5px] font-medium text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring";

function Mark() {
  return <span aria-hidden className="size-6 shrink-0 rounded-[7px] bg-[radial-gradient(circle_at_35%_30%,#ffb27a,#f2541b_55%,#7a2306)]" />;
}

function Logo({ show }: { show: Show }) {
  return (
    <Link href="/" className="flex h-10 items-center gap-2.5 rounded-lg px-1 text-[15px] font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Mark />
      <span className={label(show)}>DayBrief</span>
    </Link>
  );
}

/** A label next to an icon-only control, only while the label itself is hidden. */
function Tip({ show, text, children }: { show: Show; text: string; children: React.ReactNode }) {
  if (show === true) return <>{children}</>;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={8} className={cn(show === "auto" && "lg:hidden")}>{text}</TooltipContent>
    </Tooltip>
  );
}

export function Avatar({ initial, className }: { initial: string; className?: string }) {
  return (
    <span aria-hidden className={cn("grid size-7 shrink-0 place-items-center rounded-full bg-foreground text-[13px] font-semibold text-background", className)}>
      {initial}
    </span>
  );
}

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

/** Name, theme and sign-out, opened from the avatar. */
function AccountMenu({ name, demo, show, side, onOpenChange }: { name: string; demo: boolean; show: Show; side: "top" | "right" | "bottom"; onOpenChange?: (o: boolean) => void }) {
  const { theme, setTheme } = useTheme();
  const exit = useRef<HTMLFormElement>(null);
  const initial = name.charAt(0).toLocaleUpperCase();
  const sub = demo ? "Demo account" : "Signed in with Google";
  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <DropdownMenuTrigger
        className={cn(
          "flex items-center gap-2.5 rounded-lg text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring data-[state=open]:bg-muted",
          side === "bottom" ? "size-9 justify-center" : "h-11 w-full px-1.5"
        )}
      >
        <Avatar initial={initial} />
        <span className="sr-only">Account menu: </span>
        {side === "bottom" ? <span className="sr-only">{name}</span> : (
          <span className={cn("min-w-0 leading-tight", label(show))}>
            <span className="block truncate text-[13px] font-medium">{name}</span>
            <span className="block truncate text-xs text-muted-foreground">{demo ? "Demo" : "Google account"}</span>
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent side={side} align={side === "bottom" ? "end" : side === "right" ? "end" : "start"} sideOffset={8} className="w-60 rounded-xl p-1">
        <DropdownMenuLabel className="flex items-center gap-2.5 px-2 py-2 font-normal">
          <Avatar initial={initial} className="size-8" />
          <span className="min-w-0 leading-tight">
            <span className="block truncate text-[13.5px] font-medium text-foreground">{name}</span>
            <span className="block truncate text-xs text-muted-foreground">{sub}</span>
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <p className="px-2 pt-1.5 pb-1 text-xs text-muted-foreground" id="theme-label">Theme</p>
        <Menu.RadioGroup aria-labelledby="theme-label" value={theme} onValueChange={setTheme} className="mx-1 mb-1 grid grid-cols-3 gap-0.5 rounded-lg bg-muted p-0.5">
          {THEMES.map(({ value, label: text, icon: Icon }) => (
            <Menu.RadioItem
              key={value}
              value={value}
              onSelect={(e) => e.preventDefault()}
              className="flex h-7 cursor-default items-center justify-center gap-1.5 rounded-md text-[12.5px] font-medium text-muted-foreground outline-none select-none focus-visible:ring-2 focus-visible:ring-ring data-highlighted:text-foreground data-[state=checked]:bg-background data-[state=checked]:text-foreground data-[state=checked]:shadow-[0_0_0_1px_var(--border)]"
            >
              <Icon className="size-3.5" aria-hidden />{text}
            </Menu.RadioItem>
          ))}
        </Menu.RadioGroup>
        <DropdownMenuSeparator />
        {demo ? (
          <>
            <DropdownMenuItem className="h-8 gap-2 px-2" onSelect={() => exit.current?.requestSubmit()}><LogOut aria-hidden />Exit demo</DropdownMenuItem>
            <form ref={exit} action="/demo/exit" method="post" hidden />
          </>
        ) : (
          <DropdownMenuItem className="h-8 gap-2 px-2" onSelect={() => signOut({ redirectTo: "/signin" })}>
            <LogOut aria-hidden />Sign out
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ModeMenu({ mode, show, setMode, onOpenChange }: { mode: SidebarMode | null; show: Show; setMode: (m: SidebarMode) => void; onOpenChange: (o: boolean) => void }) {
  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <Tip show={show} text="Sidebar">
        <DropdownMenuTrigger className={cn(ITEM, "data-[state=open]:bg-muted data-[state=open]:text-foreground")}>
          <PanelLeft className="size-4 shrink-0" aria-hidden />
          <span className={label(show)}>Sidebar</span>
        </DropdownMenuTrigger>
      </Tip>
      <DropdownMenuContent side="right" align="end" sideOffset={8} className="w-48 rounded-xl p-1">
        <DropdownMenuLabel className="px-2 text-xs font-normal text-muted-foreground">Sidebar</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={mode ?? "expanded"} onValueChange={(v) => setMode(v as SidebarMode)}>
          <DropdownMenuRadioItem value="expanded" className="h-8 px-2">Expanded</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="collapsed" className="h-8 px-2">Collapsed</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="hover" className="h-8 px-2">Expand on hover</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Sidebar on tablets and up; a top bar plus a bottom tab bar on phones. */
export function SiteHeader({ demo, name, initialMode }: { demo: boolean; name: string; initialMode: SidebarMode | null }) {
  const path = usePathname();
  const [mode, setModeState] = useState(initialMode);
  const [hovered, setHovered] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const setMode = (m: SidebarMode) => {
    setModeState(m);
    setHovered(false);
    document.cookie = `${SIDEBAR_COOKIE}=${m}; path=/; max-age=31536000; samesite=lax`;
  };

  const peek = mode === "hover" && (hovered || menuOpen);
  const show: Show = mode === null ? "auto" : mode === "expanded" || peek;
  const rail = mode === null ? "w-14 lg:w-56" : mode === "expanded" ? "w-56" : "w-14";

  return (
    <>
      <aside aria-label="Sidebar" className={cn("sticky top-0 z-40 hidden h-dvh shrink-0 md:block", rail)}>
        <div
          onPointerEnter={() => setHovered(true)}
          onPointerLeave={() => setHovered(false)}
          onFocus={() => setHovered(true)}
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setHovered(false); }}
          className={cn(
            "absolute inset-y-0 left-0 flex flex-col gap-0.5 overflow-hidden border-r bg-background px-3 py-3 transition-[width,box-shadow] duration-200 ease-out motion-reduce:transition-none",
            mode === "hover" ? (peek ? "w-56 shadow-[12px_0_32px_-16px_rgb(30_20_10/0.35)]" : "w-14") : "w-full"
          )}
        >
          <div className="mb-2"><Logo show={show} /></div>
          <nav aria-label="Sections" className="grid gap-0.5">
            {LINKS.map(({ href, label: text, icon: Icon }) => {
              const active = path === href;
              return (
                <Tip key={href} show={show} text={text}>
                  <Link href={href} aria-current={active ? "page" : undefined} className={cn(ITEM, active && "bg-muted text-foreground")}>
                    <Icon className="size-4 shrink-0" aria-hidden />
                    <span className={label(show)}>{text}</span>
                  </Link>
                </Tip>
              );
            })}
          </nav>
          <div className="mt-auto grid gap-1">
            <ModeMenu mode={mode} show={show} setMode={setMode} onOpenChange={setMenuOpen} />
            <AccountMenu name={name} demo={demo} show={show} side={show === true ? "top" : "right"} onOpenChange={setMenuOpen} />
          </div>
        </div>
      </aside>

      <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-background/85 px-4 backdrop-blur md:hidden">
        <Logo show />
        <div className="flex-1" />
        <AccountMenu name={name} demo={demo} show={false} side="bottom" />
      </header>

      <nav aria-label="Sections" className="fixed inset-x-3 bottom-3 z-40 mb-[env(safe-area-inset-bottom)] grid grid-cols-5 rounded-2xl bg-foreground p-1 text-background shadow-lg md:hidden">
        {LINKS.filter((l) => PHONE_TABS.includes(l.href)).map(({ href, label: text, icon: Icon }) => {
          const active = path === href;
          return (
            <Link key={href} href={href} aria-current={active ? "page" : undefined}
              className={cn("flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium opacity-80", active && "bg-background text-foreground opacity-100")}>
              <Icon className="size-[18px]" aria-hidden />
              {text}
            </Link>
          );
        })}
        <DropdownMenu>
          <DropdownMenuTrigger
            className={cn("flex h-12 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium opacity-80 outline-none focus-visible:ring-2 focus-visible:ring-background",
              LINKS.some((l) => !PHONE_TABS.includes(l.href) && l.href === path) && "bg-background text-foreground opacity-100")}>
            <Ellipsis className="size-[18px]" aria-hidden />
            More
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="end" sideOffset={10} className="w-48 rounded-xl p-1">
            {LINKS.filter((l) => !PHONE_TABS.includes(l.href)).map(({ href, label: text, icon: Icon }) => (
              <DropdownMenuItem key={href} asChild className="h-10 gap-2.5 rounded-lg text-[14px]">
                <Link href={href} aria-current={path === href ? "page" : undefined}><Icon className="size-4" aria-hidden />{text}</Link>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
    </>
  );
}

export function DemoBanner() {
  return (
    <div className="mx-4 mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-dashed px-3 py-1.5 text-[13px] text-muted-foreground md:mx-5">
      <span aria-hidden className="size-1.5 rounded-full bg-brand" />
      <span className="flex-1">You&apos;re exploring a demo with made-up data. Changes are wiped after 24 hours.</span>
      <form action="/demo/exit" method="post">
        <button className="font-medium text-foreground underline underline-offset-2">Exit demo</button>
      </form>
    </div>
  );
}
