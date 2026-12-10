"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

const KEY = "db_routines_checked";
const GAP_MS = 10 * 60 * 1000;

/** Runs any routine that's due but hasn't run (a missed scheduler tick), at most every 10 minutes. */
export function RoutineKicker() {
  const router = useRouter();
  useEffect(() => {
    const last = Number(sessionStorage.getItem(KEY) || 0);
    if (Date.now() - last < GAP_MS) return;
    sessionStorage.setItem(KEY, String(Date.now()));
    let stop = false;
    (async () => {
      for (let i = 0; i < 3 && !stop; i++) {
        const r = await fetch("/api/routines/due", { method: "POST" }).then((x) => (x.ok ? x.json() : { ran: [] })).catch(() => ({ ran: [] }));
        if (!r.ran?.length) break;
        router.refresh();
      }
    })();
    return () => { stop = true; };
  }, [router]);
  return null;
}
