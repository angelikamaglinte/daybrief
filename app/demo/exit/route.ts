import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { endDemo } from "@/lib/demo-session";
import { DEMO_COOKIE } from "@/lib/viewer";

export async function POST(req: Request) {
  const id = (await cookies()).get(DEMO_COOKIE)?.value;
  if (id) await endDemo(id);
  const res = NextResponse.redirect(new URL("/signin", req.url), 303);
  res.cookies.delete(DEMO_COOKIE);
  return res;
}
