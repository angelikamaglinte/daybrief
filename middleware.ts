import { NextResponse } from "next/server";
import { auth } from "@/auth";

// Signed-in owner or demo visitor may pass; everyone else goes to /signin.
export default auth((req) => {
  if (req.auth || req.cookies.has("ld_demo")) return NextResponse.next();
  return NextResponse.redirect(new URL("/signin", req.nextUrl));
});

export const config = {
  matcher: ["/((?!api/auth|signin|demo|_next/static|_next/image|favicon.ico|icon.svg|robots.txt|manifest.webmanifest|opengraph-image).*)"],
};
