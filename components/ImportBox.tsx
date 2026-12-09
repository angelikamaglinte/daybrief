"use client";
import { useActionState } from "react";
import { importPr } from "@/lib/actions";

export default function ImportBox({ groq }: { groq: boolean }) {
  const [msg, action, pending] = useActionState(importPr, "");
  return (
    <form action={action} className="stackf">
      <label>
        Paste your agent&apos;s export
        <textarea name="text" placeholder='{"roles": [...], "pathways": [...]}' />
      </label>
      <p className="muted small" style={{ margin: 0 }}>
        JSON in the format above imports as roles, pathways, key dates and notes.
        {groq ? " Plain text is organized by Groq first." : " Plain text is saved as a note."}
      </p>
      <div className="row" style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <button className="btn" disabled={pending}>{pending ? "Importing…" : "Import"}</button>
        {msg && <span className="small" role="status">{msg}</span>}
      </div>
    </form>
  );
}
