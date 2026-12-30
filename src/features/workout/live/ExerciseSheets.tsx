"use client";
import { useState } from "react";
import { ActionMenu, Button, ConfirmDanger, Field, Sheet, SheetOption, Textarea, type ActionMenuItem } from "@/src/components/ui";
import { REST_PRESETS, formatSeconds, restSummary } from "../format";
import { NotesLogList } from "../NotesLogList";
import type { ExerciseDraft } from "../state";
import type { NoteEntry } from "../types";

export type ExerciseSheet = "note" | "notes" | "rest" | "remove";

const NOTE_MAX = 500;

function NoteForm({ initial, onSave }: { initial: string; onSave(note: string): void }) {
  const [text, setText] = useState(initial);
  return (
    <div className="grid gap-3.5">
      <Field label="Nota" htmlFor="live-note">
        <Textarea rows={3} value={text} maxLength={NOTE_MAX} placeholder="¿Qué querés acordarte la próxima?" onChange={(e) => setText(e.target.value)} />
      </Field>
      <Button size="lg" fullWidth onClick={() => onSave(text)}>
        Guardar nota
      </Button>
    </div>
  );
}

/** El menú "⋯" de un ejercicio en vivo y las hojas a las que lleva. */
export function ExerciseSheets({
  exercise,
  first,
  last,
  notesLog,
  sheet,
  onSheet,
  onNote,
  onRest,
  onMove,
  onReplace,
  onRemove,
  className,
}: {
  exercise: ExerciseDraft;
  first: boolean;
  last: boolean;
  notesLog: NoteEntry[];
  sheet: ExerciseSheet | null;
  onSheet(sheet: ExerciseSheet | null): void;
  onNote(note: string): void;
  onRest(seconds: number): void;
  onMove(dir: -1 | 1): void;
  onReplace(): void;
  onRemove(): void;
  className?: string;
}) {
  const { name } = exercise.exercise;
  const done = exercise.sets.filter((s) => s.completed).length;
  const close = () => onSheet(null);

  const items: ActionMenuItem[] = [
    { id: "note", label: "Nota de hoy", detail: exercise.notes || undefined, onSelect: () => onSheet("note") },
    {
      id: "notes",
      label: "Notas anteriores",
      detail: notesLog.length === 0 ? "Todavía no hay" : notesLog.length === 1 ? "1 nota" : `${notesLog.length} notas`,
      onSelect: () => onSheet("notes"),
    },
    { id: "rest", label: "Cambiar el descanso", detail: restSummary(exercise.restSeconds, "live"), onSelect: () => onSheet("rest") },
    ...(first ? [] : [{ id: "up", label: "Subir", onSelect: () => onMove(-1) }]),
    ...(last ? [] : [{ id: "down", label: "Bajar", onSelect: () => onMove(1) }]),
    { id: "replace", label: "Cambiar ejercicio", onSelect: onReplace },
    // Sin series hechas se quita y se puede deshacer; con series hechas, primero se pregunta.
    { id: "remove", label: "Quitar", danger: true, onSelect: () => (done > 0 ? onSheet("remove") : onRemove()) },
  ];

  return (
    <>
      <ActionMenu label={`Opciones de ${name}`} title={name} items={items} className={className} />
      <Sheet open={sheet === "note"} onClose={close} title={`Nota de hoy · ${name}`}>
        {sheet === "note" ? (
          <NoteForm
            initial={exercise.notes}
            onSave={(note) => {
              onNote(note);
              close();
            }}
          />
        ) : null}
      </Sheet>
      <Sheet open={sheet === "notes"} onClose={close} title={`Notas · ${name}`}>
        {sheet === "notes" ? <NotesLogList entries={notesLog} /> : null}
      </Sheet>
      <Sheet open={sheet === "rest"} onClose={close} title={`Descanso · ${name}`}>
        <p className="text-ui-sm text-fg-muted">Cuánto descansás entre series de este ejercicio.</p>
        <div className="-mx-2 mt-2 grid gap-1">
          {REST_PRESETS.map((s) => (
            <SheetOption
              key={s}
              selected={exercise.restSeconds === s}
              onClick={() => {
                onRest(s);
                close();
              }}
            >
              {s === 0 ? "Sin descanso" : formatSeconds(s)}
            </SheetOption>
          ))}
        </div>
      </Sheet>
      <ConfirmDanger
        open={sheet === "remove"}
        title={`¿Quitar ${name}?`}
        description={done === 1 ? "Ya hiciste 1 serie. Se va con el ejercicio." : `Ya hiciste ${done} series. Se van con el ejercicio.`}
        confirmLabel="Quitar ejercicio"
        safeLabel="No quitar"
        onClose={close}
        onConfirm={() => {
          close();
          onRemove();
        }}
      />
    </>
  );
}
