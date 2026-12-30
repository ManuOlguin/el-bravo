"use client";
import { useState, useTransition } from "react";
import { Button, Icon, InlineNotice, Sheet, cn, toast } from "@/src/components/ui";
import { applyWorkoutToRoutineAction } from "@/src/server/actions/activities";
import { changeText } from "../routine-changes";
import type { WorkoutRoutineChanges } from "../server/routine-changes";

/** Lo que hoy fue distinto de la rutina, uno por renglón. Lo que se ve es lo que se guarda: si la rutina cambió mientras tanto, primero muestra los cambios de ahora. */
export function RoutineChangesSheet({
  open,
  onClose,
  activityId,
  routine: { routineName, changes, mark },
  onSaved,
  onChanged,
  onDiscard,
}: {
  open: boolean;
  onClose(): void;
  activityId: string;
  routine: WorkoutRoutineChanges;
  onSaved(): void;
  /** La rutina cambió después de abrir la hoja: no se guardó nada y estos son los cambios de ahora. */
  onChanged(now: WorkoutRoutineChanges): void;
  /** "Dejarla como estaba". */
  onDiscard(): void;
}) {
  const [pending, start] = useTransition();
  const [moved, setMoved] = useState(false);
  const save = () =>
    start(async () => {
      const r = await applyWorkoutToRoutineAction(activityId, mark).catch(() => null);
      if (!r?.ok) {
        toast.error(r?.error ?? "No pudimos guardar la rutina. Revisá tu conexión y probá de nuevo.");
        return;
      }
      if (!r.data.saved) {
        setMoved(true);
        onChanged(r.data);
        return;
      }
      toast.success("Guardado en la rutina");
      onSaved();
    });

  return (
    <Sheet open={open} onClose={onClose} title={`Cambios en ${routineName}`}>
      {moved && (
        <div className="mb-3">
          <InlineNotice>La rutina cambió mientras tanto. Esto es lo que cambiaría ahora.</InlineNotice>
        </div>
      )}
      <ul className="grid gap-2">
        {changes.map((c, i) => {
          const { title, detail } = changeText(c);
          return (
            <li key={i} className="flex items-center gap-3 rounded-key bg-well px-3.5 py-3">
              <span className="min-w-0 flex-1">
                <span className="block text-ui-sm font-bold break-words">{title}</span>
                <span className={cn("block break-words", c.kind === "weight" ? "font-number text-ui-lg" : "text-ui-sm text-fg-muted")}>{detail}</span>
              </span>
              <Icon name="check" size={18} className="shrink-0 text-primary" />
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-ui-sm text-fg-muted">Lo demás queda como está, también lo que no hiciste.</p>
      <Button size="lg" fullWidth className="mt-5" pending={pending} onClick={save}>
        Guardar en la rutina
      </Button>
      <Button variant="secondary" fullWidth className="mt-3" disabled={pending} onClick={onDiscard}>
        Dejarla como estaba
      </Button>
    </Sheet>
  );
}
