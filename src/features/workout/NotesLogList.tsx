"use client";
import { shortDate, todayLocalDate } from "./format";
import type { NoteEntry } from "./types";

/** Lo que la persona fue anotando en un ejercicio, entrenamiento por entrenamiento, lo más nuevo primero. */
export function NotesLogList({ entries }: { entries: NoteEntry[] }) {
  if (entries.length === 0) return <p className="text-ui-sm text-fg-muted">Todavía no dejaste notas. Podés escribir una en cada entrenamiento.</p>;
  const today = todayLocalDate();
  return (
    <ol className="grid gap-1.5">
      {entries.map((n) => (
        <li key={n.activityId} className="flex flex-wrap gap-x-3 gap-y-1 rounded-xl bg-well px-3.5 py-3 text-ui-sm">
          <span className="w-20 shrink-0 text-fg-muted">{shortDate(n.localDate, today)}</span>
          <p className="min-w-[min(100%,8rem)] flex-1 break-words whitespace-pre-wrap">{n.note}</p>
        </li>
      ))}
    </ol>
  );
}
