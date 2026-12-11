"use client";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { TextArea, TextInput } from "@/components/form-controls";
import { Field } from "@/components/field";
import { addPrompt, updatePrompt } from "@/lib/hub-actions";

export type PromptItem = { id: string; title: string; category: string; body: string; updatedAt: string };

export function PromptForm({ prompt, categories }: { prompt?: PromptItem; categories: string[] }) {
  const [open, setOpen] = useState(false);
  const f = (k: string) => `prompt-${prompt?.id ?? "new"}-${k}`;
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        {prompt ? (
          <Button variant="ghost" size="icon-lg" aria-label={`Edit ${prompt.title}`}><Pencil className="size-4" /></Button>
        ) : (
          <Button size="lg"><Plus /> New prompt</Button>
        )}
      </SheetTrigger>
      <SheetContent className="w-full sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{prompt ? "Edit prompt" : "Save a prompt"}</SheetTitle>
          <SheetDescription>Paste it from ChatGPT. Use [brackets] for the parts you fill in each time.</SheetDescription>
        </SheetHeader>
        <ActionForm action={prompt ? updatePrompt : addPrompt} reset={!prompt} onDone={() => setOpen(false)} className="grid gap-3 overflow-y-auto px-4 pb-4">
          {prompt && <input type="hidden" name="id" value={prompt.id} />}
          <Field label="Name" htmlFor={f("title")}><TextInput id={f("title")} name="title" required defaultValue={prompt?.title} placeholder="e.g. Tailor my resume to a job post" /></Field>
          <Field label="Category" htmlFor={f("cat")}>
            <TextInput id={f("cat")} name="category" list={f("cats")} defaultValue={prompt?.category} placeholder="e.g. Job search, French, DSA" autoComplete="off" />
            <datalist id={f("cats")}>{categories.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Prompt" htmlFor={f("body")}><TextArea id={f("body")} name="body" required defaultValue={prompt?.body} className="min-h-64 font-mono text-[13px]" /></Field>
          <SubmitButton>{prompt ? "Save" : "Save prompt"}</SubmitButton>
        </ActionForm>
      </SheetContent>
    </Sheet>
  );
}
