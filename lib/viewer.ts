import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { auth } from "@/auth";

export const DEMO_COOKIE = "ld_demo";

export type Viewer =
  | { kind: "user"; ownerId: string; name: string | null; demo: false }
  | { kind: "demo"; ownerId: string; name: string; demo: true };

/** Who is looking at the page: the signed-in owner, or a demo visitor. Cached per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const session = await auth();
  if (session?.user?.email) {
    return { kind: "user", ownerId: session.user.email.toLowerCase(), name: session.user.name ?? null, demo: false };
  }
  const demo = (await cookies()).get(DEMO_COOKIE)?.value;
  if (demo && /^demo_[a-z0-9]{16,40}$/.test(demo)) {
    return { kind: "demo", ownerId: demo, name: "Alex", demo: true };
  }
  return null;
});

export async function requireViewer() {
  const v = await getViewer();
  if (!v) throw new Error("Not signed in");
  return v;
}
