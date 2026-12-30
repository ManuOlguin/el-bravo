"use client";
import { useState } from "react";
import { Icon, type IconName } from "@/src/components/ui";
import { PRIVATE_PLACEHOLDER, PUBLIC_PLACEHOLDER } from "./notes-view";
import { WorkoutNotesEditor, type NotesValue } from "./WorkoutNotesEditor";

/** "Tus notas" en un entrenamiento propio: un renglón por nota. Tocar uno abre el editor en ese campo. */
export function WorkoutNoteRows({ activityId, title, audience, ...notes }: NotesValue & { activityId: string; title: string; audience: string | null }) {
  const [editing, setEditing] = useState<"public" | "private" | null>(null);
  const row = (which: "public" | "private", icon: IconName, label: string, text: string | null, placeholder: string) => (
    <button type="button" onClick={() => setEditing(which)} className="flex min-h-14 w-full items-start gap-3 rounded-key bg-well px-3.5 py-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg">
      <Icon name={icon} size={18} className="mt-0.5 shrink-0 text-fg-muted" />
      <span className="min-w-0 flex-1">
        <span className="block text-ui-xs text-fg-muted">{label}</span>
        <span className={text ? "block text-ui-sm break-words whitespace-pre-wrap" : "block text-ui-sm text-fg-muted"}>{text ?? placeholder}</span>
      </span>
      <Icon name="pencil" size={16} className="mt-0.5 shrink-0 text-fg-muted" />
    </button>
  );
  return (
    <>
      <div className="grid grid-cols-1 gap-2">
        {row("public", "groups", "Para tus amigos", notes.publicNote, PUBLIC_PLACEHOLDER)}
        {row("private", "lock", "Solo para vos", notes.privateNote, PRIVATE_PLACEHOLDER)}
      </div>
      <WorkoutNotesEditor open={editing !== null} onClose={() => setEditing(null)} activityId={activityId} title={title} initial={notes} audience={audience} focus={editing ?? "public"} />
    </>
  );
}

