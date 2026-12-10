import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import { cn } from "@/lib/utils";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { cookies } from "next/headers";
import { DemoBanner, SiteHeader } from "@/components/site-header";
import { SIDEBAR_COOKIE, parseSidebarMode } from "@/lib/sidebar";
import { getViewer } from "@/lib/viewer";
import { RoutineKicker } from "@/components/routine-kicker";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });

export const metadata: Metadata = {
  title: { default: "DayBrief", template: "%s · DayBrief" },
  description: "Your day in one place: Gmail, Google Calendar, tasks, job search and PR goals, grouped into morning, afternoon and evening briefs.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#f6f4f2" }, { media: "(prefers-color-scheme: dark)", color: "#121110" }],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  const sidebar = parseSidebarMode((await cookies()).get(SIDEBAR_COOKIE)?.value);
  return (
    <html lang="en" suppressHydrationWarning className={cn(geist.variable, "font-sans antialiased")}>
      <body className={cn("min-h-dvh bg-background text-foreground", viewer && "pb-24 md:pb-0")}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <TooltipProvider>
            <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
              Skip to content
            </a>
            {viewer ? (
              <div className="md:flex">
                <SiteHeader demo={viewer.demo} name={viewer.name ?? "You"} initialMode={sidebar} />
                <div className="min-w-0 flex-1">
                  {viewer.demo && <DemoBanner />}
                  {children}
                </div>
                {!viewer.demo && <RoutineKicker />}
              </div>
            ) : children}
            <Toaster position="bottom-center" mobileOffset={{ bottom: 88 }} />
          </TooltipProvider>
        </ThemeProvider>
        {/* Vercel serves these scripts only on its own platform. */}
        {process.env.VERCEL && <Analytics />}
        {process.env.VERCEL && <SpeedInsights />}
      </body>
    </html>
  );
}
