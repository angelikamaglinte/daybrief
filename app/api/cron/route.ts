import { NextResponse } from "next/server";
import { runAllDue } from "@/lib/routines/run";

// Vercel Cron calls this (see vercel.json) with "Authorization: Bearer $CRON_SECRET".
// It runs whatever routines are due; anything a tick misses runs when you next open DayBrief.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const ran = await runAllDue(50_000);
  return NextResponse.json({ ok: true, owners: Object.keys(ran).length, ran: Object.values(ran).flat().length });
}
