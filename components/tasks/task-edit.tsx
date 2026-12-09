"use client";
import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { Choice, TextArea, TextInput } from "@/components/form-controls";
import { Field } from "@/components/field";
import { updateTask } from "@/lib/actions";
import { CATEGORIES } from "@/lib/validation";
import { REPEAT_OPTIONS } from "@/components/tasks/options";

type T = { id: string; title: string; category: string; due: string | null; repeat: string; notes: string | null };

export function TaskEdit({ task }: { task: T }) {
  const [open, setOpen] = useState(false);
  const f = (k: string) => `edit-${task.id}-${k}`;
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon-lg" aria-label={`Edit ${task.title}`}><Pencil className="size-4" /></Button>
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Edit task</SheetTitle>
          <SheetDescription>Changes save to this task only.</SheetDescription>
        </SheetHeader>
        <ActionForm action={updateTask} reset={false} onDone={() => setOpen(false)} className="grid gap-4 px-4">
          <input type="hidden" name="id" value={task.id} />
          <Field label="Title" htmlFor={f("title")}><TextInput id={f("title")} name="title" defaultValue={task.title} required /></Field>
          <Field label="Category" htmlFor={f("cat")}><Choice id={f("cat")} name="category" options={CATEGORIES} defaultValue={task.category} /></Field>
          <Field label="Due" htmlFor={f("due")}><TextInput id={f("due")} type="date" name="due" defaultValue={task.due ?? ""} /></Field>
          <Field label="Repeat" htmlFor={f("rep")}><Choice id={f("rep")} name="repeat" options={REPEAT_OPTIONS} defaultValue={task.repeat} /></Field>
          <Field label="Notes" htmlFor={f("notes")}><TextArea id={f("notes")} name="notes" defaultValue={task.notes ?? ""} /></Field>
          <SubmitButton>Save</SubmitButton>
        </ActionForm>
      </SheetContent>
    </Sheet>
  );
}
