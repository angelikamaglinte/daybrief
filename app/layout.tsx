import type { Metadata, Viewport } from "next";
import "./globals.css";
import { auth, signOut } from "@/auth";
import Nav from "@/components/Nav";

export const metadata: Metadata = {
  title: "Life Dashboard",
  description: "Your day in one place: email, calendar, tasks, job search and PR goals.",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#1240e0" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@500;600;700&display=swap"
        />
      </head>
      <body>
        {session && (
          <header className="top">
            <div className="wrap">
              <a className="brand" href="/">Life</a>
              <Nav />
              <form action={async () => { "use server"; await signOut({ redirectTo: "/signin" }); }}>
                <button className="signout">Sign out</button>
              </form>
            </div>
          </header>
        )}
        {children}
      </body>
    </html>
  );
}
