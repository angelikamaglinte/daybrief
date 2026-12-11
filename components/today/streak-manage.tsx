"use client";
import { useState } from "react";
import { Settings2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { CheckField, TextInput } from "@/components/form-controls";
import { Field } from "@/components/field";
import { ActionButton } from "@/components/action-button";
import { addHabit, deleteHabit, setHabitRestWeekends } from "@/lib/hub-actions";
import { toast } from "sonner";

type H = { id: string; name: string; kind: string; restWeekends: boolean };
const HOW: Record<string, string> = { manual: "You tick it", applications: "Counted from your Jobs log", visits: "Counted when you open DayBrief" };

export function StreakManage({ habits }: { habits: H[] }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" className="h-7 text-[12.5px]"><Settings2 className="size-3.5" aria-hidden />Edit</Button>
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Your streaks</SheetTitle>
          <SheetDescription>A streak counts the days in a row you did it. Today doesn&apos;t break it until the day is over.</SheetDescription>
        </SheetHeader>
        <div className="grid gap-4 overflow-y-auto px-4 pb-4">
          <ul className="divide-y rounded-lg border">
            {habits.map((h) => (
              <li key={h.id} className="flex items-center gap-2 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-medium">{h.name}</p>
                  <p className="text-xs text-muted-foreground">{HOW[h.kind] ?? HOW.manual}</p>
                  <label className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                    <Checkbox defaultChecked={h.restWeekends} className="size-4"
                      onCheckedChange={async (v) => {
                        const on = v === true;
                        const r = await setHabitRestWeekends(h.id, on).catch(() => null);
                        if (!r?.ok) toast.error(r?.message ?? "That didn't save. Try again.");
                      }} />
                    Weekends don&apos;t break it
                  </label>
                </div>
                <ActionButton action={deleteHabit.bind(null, h.id)} variant="ghost" size="icon-lg" aria-label={`Remove ${h.name}`}><Trash2 className="size-4" /></ActionButton>
              </li>
            ))}
          </ul>
          <ActionForm action={addHabit} className="grid gap-3 rounded-lg border p-3">
            <p className="text-[13px] font-medium">Add a streak</p>
            <Field label="Name" htmlFor="habit-name"><TextInput id="habit-name" name="name" required placeholder="e.g. Read 20 minutes" /></Field>
            <CheckField id="habit-rest" name="restWeekends" label="Weekends don't break it" />
            <SubmitButton>Add streak</SubmitButton>
          </ActionForm>
        </div>
      </SheetContent>
    </Sheet>
  );
}
