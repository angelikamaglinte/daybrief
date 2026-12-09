import { NextResponse } from "next/server";
import { createDemo } from "@/lib/demo-session";
import { DEMO_COOKIE } from "@/lib/viewer";

export const dynamic = "force-dynamic";

// GET /demo starts a fresh sample-data session (no sign-in) and opens the dashboard.
export async function GET(req: Request) {
  const id = await createDemo();
  const res = NextResponse.redirect(new URL("/", req.url), 303);
  res.cookies.set(DEMO_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 24 * 3600,
    path: "/",
  });
  return res;
}
