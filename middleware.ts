import { NextResponse } from "next/server";
import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

// The middleware runs on the edge, so it uses the settings without database access.
const { auth } = NextAuth(authConfig);

// Signed-in owner or demo visitor may pass; everyone else goes to /signin.
// /api/cron checks its own secret (Vercel Cron has no session).
export default auth((req) => {
  if (req.auth || req.cookies.has("ld_demo")) return NextResponse.next();
  return NextResponse.redirect(new URL("/signin", req.nextUrl));
});

export const config = {
  matcher: ["/((?!api/auth|api/cron|signin|demo|_next/static|_next/image|favicon.ico|icon.svg|robots.txt|manifest.webmanifest|opengraph-image).*)"],
};
