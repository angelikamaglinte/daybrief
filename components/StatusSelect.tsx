"use client";
import { useTransition } from "react";
import { setAppStatus } from "@/lib/actions";
import { STATUSES } from "@/lib/stats";

export default function StatusSelect({ id, value }: { id: string; value: string }) {
  const [pending, start] = useTransition();
  return (
    <select
      aria-label="Status"
      defaultValue={value}
      disabled={pending}
      onChange={(e) => start(() => setAppStatus(id, e.target.value))}
    >
      {STATUSES.map((s) => <option key={s}>{s}</option>)}
    </select>
  );
}
