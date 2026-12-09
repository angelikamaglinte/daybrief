import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";
import { cn } from "@/lib/utils";
import { ThemeProvider } from "@/components/theme-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { SiteHeader } from "@/components/site-header";
import { getViewer } from "@/lib/viewer";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const space = Space_Grotesk({ subsets: ["latin"], variable: "--font-space", weight: ["500", "600", "700"] });

export const metadata: Metadata = {
  title: { default: "Life Dashboard", template: "%s · Life Dashboard" },
  description: "Your day in one place: Gmail, Google Calendar, tasks, job search and PR goals, grouped into morning, afternoon and evening briefs.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: "#1240e0" }, { media: "(prefers-color-scheme: dark)", color: "#121828" }],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  return (
    <html lang="en" suppressHydrationWarning className={cn(inter.variable, space.variable, "font-sans antialiased")}>
      <body className={cn("min-h-dvh bg-background text-foreground", viewer && "pb-20 md:pb-0")}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <TooltipProvider>
            <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-primary-foreground">
              Skip to content
            </a>
            {viewer && <SiteHeader demo={viewer.demo} name={viewer.name} />}
            {children}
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
