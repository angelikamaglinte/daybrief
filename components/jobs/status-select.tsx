"use client";
import { useTransition } from "react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { setAppStatus } from "@/lib/actions";
import { STATUSES } from "@/lib/stats";

export function StatusSelect({ id, value, label }: { id: string; value: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <Select
      defaultValue={value}
      disabled={pending}
      onValueChange={(v) => start(async () => {
        const r = await setAppStatus(id, v);
        if (r.ok) toast.success(r.message); else toast.error(r.message);
      })}
    >
      <SelectTrigger aria-label={label} className="h-10 w-36 data-[size=default]:h-10"><SelectValue /></SelectTrigger>
      <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
    </Select>
  );
}
