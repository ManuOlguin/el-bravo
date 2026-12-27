"use client";
import { useState } from "react";
import { IconButton, Sheet } from "@/src/components/ui";
import { shortDate, todayLocalDate } from "./format";
import { NoteIcon } from "./icons";
import type { NoteEntry } from "./types";

/** Ícono que abre las notas que el usuario dejó en un ejercicio cada vez que hizo la rutina. */
export function NotesLogButton({ entries, exerciseName, icon = <NoteIcon /> }: { entries: NoteEntry[]; exerciseName: string; icon?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton label={`Notas de ${exerciseName} (${entries.length})`} onClick={() => setOpen(true)} className={entries.length ? "text-primary" : "text-fg-subtle"}>
        {icon}
      </IconButton>
      <Sheet open={open} onClose={() => setOpen(false)} title={`Notas · ${exerciseName}`}>
        {entries.length === 0 ? (
          <p className="text-sm text-fg-muted">Todavía no dejaste notas. Podés escribir una en cada entrenamiento.</p>
        ) : open ? (
          <ol className="divide-y divide-border">
            {entries.map((n) => (
              <li key={n.activityId} className="flex gap-3 py-2.5 text-sm">
                <span className="w-20 shrink-0 text-fg-subtle">{shortDate(n.localDate, todayLocalDate())}</span>
                <p className="min-w-0 flex-1 whitespace-pre-wrap break-words">{n.note}</p>
              </li>
            ))}
          </ol>
        ) : null}
      </Sheet>
    </>
  );
}
