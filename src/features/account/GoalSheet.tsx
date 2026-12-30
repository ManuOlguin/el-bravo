"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, Sheet, toast, toastResult } from "@/src/components/ui";
import { closeSheetThen } from "@/src/lib/nav/back";
import { updateWeeklyGoalAction } from "@/src/server/actions/account";
import type { GoalState } from "@/src/server/stats/goal";
import { GoalNote, GoalPicker } from "./GoalPicker";

function GoalForm({ goal }: { goal: GoalState }) {
  const router = useRouter();
  const [value, setValue] = useState(goal.pending ?? goal.current);
  const [saving, start] = useTransition();
  const save = () =>
    start(async () => {
      const result = await updateWeeklyGoalAction(value).catch(() => null);
      if (!result) return void toast.error("No pudimos conectarnos. Probá de nuevo.");
      if (toastResult(result)) closeSheetThen(() => router.refresh());
    });
  return (
    <>
      <p className="text-ui-sm text-fg-muted">Con esos días cumplís tu semana.</p>
      <fieldset className="mt-2.5" disabled={saving}>
        <legend className="sr-only">Días por semana</legend>
        <GoalPicker value={value} onChange={setValue} />
      </fieldset>
      <GoalNote value={value} goal={goal} />
      <p className="mt-3.5 text-ui-xs text-fg-muted">En una temporada vale el objetivo del grupo, que lo elige quien administra.</p>
      <Button size="lg" fullWidth className="mt-5" pending={saving} onClick={save}>
        Guardar
      </Button>
    </>
  );
}

/** Elegir el objetivo semanal desde Ajustes. Se arma al abrir: arranca siempre con lo guardado. */
export function GoalSheet({ open, onClose, goal }: { open: boolean; onClose(): void; goal: GoalState }) {
  return (
    <Sheet open={open} onClose={onClose} title="¿Cuántos días por semana?">
      {open ? <GoalForm goal={goal} /> : null}
    </Sheet>
  );
}
