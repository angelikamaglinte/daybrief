import { NextResponse } from "next/server";
import { getViewer } from "@/lib/viewer";
import { runDueFor } from "@/lib/routines/run";

// Opening DayBrief runs any routine whose time has passed today and hasn't run yet,
// so a missed scheduler tick only delays a run until you look.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST() {
  const v = await getViewer();
  if (!v || v.demo) return NextResponse.json({ ran: [] });
  const ran = await runDueFor(v.ownerId, 40_000, 1);
  return NextResponse.json({ ran });
}
