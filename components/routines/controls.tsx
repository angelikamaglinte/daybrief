"use client";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { saveSchedule, setBackgroundAccessAction, setRoutineEnabled } from "@/lib/routine-actions";
import { DAY_LETTERS, DAY_NAMES } from "@/lib/routines/schedule";
import { cn } from "@/lib/utils";
import type { ActionResult } from "@/lib/actions";

function Switch({ checked, label, onChange, disabled }: { checked: boolean; label: string; onChange: (on: boolean) => Promise<ActionResult>; disabled?: boolean }) {
  const [on, setOn] = useState(checked);
  const [pending, start] = useTransition();
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={label} disabled={pending || disabled}
      onClick={() => start(async () => {
        const next = !on;
        setOn(next);
        const r = await onChange(next);
        if (!r.ok) { setOn(!next); toast.error(r.message); } else toast.success(r.message);
      })}
      className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50", on ? "bg-brand" : "bg-muted-foreground/30")}
    >
      <span aria-hidden className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow transition-[left]", on ? "left-[18px]" : "left-0.5")} />
    </button>
  );
}

export function RoutineSwitch({ kind, enabled, name, disabled }: { kind: string; enabled: boolean; name: string; disabled?: boolean }) {
  return <Switch checked={enabled} label={`${name}: run on schedule`} onChange={(on) => setRoutineEnabled(kind, on)} disabled={disabled} />;
}

export function BackgroundSwitch({ on }: { on: boolean }) {
  return <Switch checked={on} label="Keep Google access for scheduled runs" onChange={(v) => setBackgroundAccessAction(v)} />;
}

/** Day letters and a time, inside a small disclosure under each routine. */
export function ScheduleForm({ kind, days, time, enabled, name }: { kind: string; days: number[]; time: string; enabled: boolean; name: string }) {
  return (
    <details className="group">
      <summary className="inline-flex h-7 cursor-pointer list-none items-center rounded-md px-2 text-[12.5px] text-muted-foreground hover:bg-muted hover:text-foreground [&::-webkit-details-marker]:hidden">
        Edit schedule<span className="sr-only"> for {name}</span>
      </summary>
      <ActionForm action={saveSchedule} reset={false} className="mt-2 flex flex-wrap items-end gap-3 rounded-lg bg-muted/50 p-3">
        <input type="hidden" name="kind" value={kind} />
        {enabled && <input type="hidden" name="enabled" value="on" />}
        <fieldset>
          <legend className="mb-1.5 text-xs text-muted-foreground">Days</legend>
          <div className="flex gap-1">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => (
              <label key={d} className="relative">
                <input type="checkbox" name="days" value={d} defaultChecked={days.includes(d)} className="peer absolute inset-0 cursor-pointer opacity-0" />
                <span aria-hidden className="grid size-8 place-items-center rounded-md border bg-background text-xs font-medium text-muted-foreground peer-checked:border-foreground peer-checked:bg-foreground peer-checked:text-background peer-focus-visible:ring-2 peer-focus-visible:ring-ring">
                  {DAY_LETTERS[d]}
                </span>
                <span className="sr-only">{DAY_NAMES[d]}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="grid gap-1.5 text-xs text-muted-foreground">
          Time
          <input type="time" name="time" defaultValue={time} required className="h-8 rounded-md border bg-background px-2 text-sm text-foreground" />
        </label>
        <SubmitButton size="sm">Save schedule</SubmitButton>
      </ActionForm>
    </details>
  );
}
