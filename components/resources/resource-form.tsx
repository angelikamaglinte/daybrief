"use client";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { TextInput } from "@/components/form-controls";
import { Field } from "@/components/field";
import { addResource, updateResource } from "@/lib/hub-actions";

type R = { id: string; category: string; title: string; url: string; note: string | null };

/** Add a link (no `resource`), or edit one. Category is free text with your existing ones suggested. */
export function ResourceForm({ resource, categories, category }: { resource?: R; categories: string[]; category?: string }) {
  const [open, setOpen] = useState(false);
  const key = resource?.id ?? `new-${category ?? "any"}`;
  const f = (k: string) => `res-${key}-${k}`;
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {resource ? (
          <Button variant="ghost" size="icon-lg" aria-label={`Edit ${resource.title}`}><Pencil className="size-4" /></Button>
        ) : category ? (
          <Button variant="ghost" size="icon-lg" aria-label={`Add a link to ${category}`}><Plus className="size-4" /></Button>
        ) : (
          <Button size="lg"><Plus /> Add link</Button>
        )}
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{resource ? "Edit link" : "Add a link"}</SheetTitle>
          <SheetDescription>Type a new category name to start a new group.</SheetDescription>
        </SheetHeader>
        <ActionForm action={resource ? updateResource : addResource} reset={!resource} onDone={() => setOpen(false)} className="grid gap-3 px-4">
          {resource && <input type="hidden" name="id" value={resource.id} />}
          <Field label="Name" htmlFor={f("title")}><TextInput id={f("title")} name="title" required defaultValue={resource?.title} placeholder="e.g. Budget Flow" /></Field>
          <Field label="Link" htmlFor={f("url")}><TextInput id={f("url")} name="url" type="url" required defaultValue={resource?.url} placeholder="https://" inputMode="url" /></Field>
          <Field label="Category" htmlFor={f("cat")}>
            <TextInput id={f("cat")} name="category" required list={f("cats")} defaultValue={resource?.category ?? category} placeholder="e.g. Startup apps" autoComplete="off" />
            <datalist id={f("cats")}>{categories.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Note (optional)" htmlFor={f("note")}><TextInput id={f("note")} name="note" defaultValue={resource?.note ?? ""} placeholder="e.g. Live site, or what it's for" /></Field>
          <SubmitButton>{resource ? "Save" : "Add link"}</SubmitButton>
        </ActionForm>
      </SheetContent>
    </Sheet>
  );
}
