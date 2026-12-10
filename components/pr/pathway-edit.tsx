"use client";
import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { ActionButton } from "@/components/action-button";
import { Choice, TextArea } from "@/components/form-controls";
import { Field } from "@/components/field";
import { deletePathway, updatePathway } from "@/lib/actions";
import { PATH_STATUS } from "@/lib/validation";

type P = { id: string; name: string; status: string; summary: string | null; steps: string | null };

export function PathwayEdit({ p }: { p: P }) {
  const [open, setOpen] = useState(false);
  const f = (k: string) => `pw-${p.id}-${k}`;
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild><Button variant="ghost" size="icon-lg" aria-label={`Edit ${p.name}`}><Pencil className="size-4" /></Button></SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader><SheetTitle>{p.name}</SheetTitle><SheetDescription>Update your status, notes and steps.</SheetDescription></SheetHeader>
        <ActionForm action={updatePathway} reset={false} onDone={() => setOpen(false)} className="grid gap-3 px-4">
          <input type="hidden" name="id" value={p.id} />
          <Field label="Status" htmlFor={f("status")}><Choice id={f("status")} name="status" options={PATH_STATUS} defaultValue={p.status} /></Field>
          <Field label="Summary" htmlFor={f("summary")}><TextArea id={f("summary")} name="summary" defaultValue={p.summary ?? ""} /></Field>
          <Field label="Steps (one per line, “[x] ” marks done)" htmlFor={f("steps")}><TextArea id={f("steps")} name="steps" defaultValue={p.steps ?? ""} className="min-h-40" /></Field>
          <SubmitButton>Save</SubmitButton>
        </ActionForm>
        <div className="px-4 pb-6">
          <ActionButton action={deletePathway.bind(null, p.id)} variant="ghost" size="lg" className="text-destructive">Delete pathway</ActionButton>
        </div>
      </SheetContent>
    </Sheet>
  );
}
