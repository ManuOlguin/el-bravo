"use client";
import { useState, useTransition } from "react";
import { Button, ConfirmDanger, toast } from "@/src/components/ui";
import { plural } from "@/src/lib/plural";
import { useLeaveTo } from "@/src/lib/nav/back";
import { deleteActivityAction } from "@/src/server/actions/activities";

/**
 * Borra un entrenamiento. Cuántos puntos se pierden solo se sabe recalculando (puede caerse la semana, o contar otro del
 * mismo día), así que antes no se dice ningún número: el aviso de después trae la diferencia real.
 */
export function DeleteWorkoutButton({ activityId }: { activityId: string }) {
  const leaveTo = useLeaveTo();
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();

  const remove = () => {
    start(async () => {
      const r = await deleteActivityAction(activityId).catch(() => null);
      if (!r?.ok) {
        toast.error(r?.error ?? "No pudimos borrarlo. Revisá tu conexión y probá de nuevo.");
        return;
      }
      const lost = r.data.effects.scoring.reduce((n, s) => n + Math.max(0, s.totalBefore - s.totalAfter), 0);
      const downgraded = r.data.effects.badges.filter((b) => b.levelAfter < b.levelBefore).map((b) => b.name);
      toast.success(lost > 0 ? `Borraste el entrenamiento (−${plural(lost, "punto", "puntos")}).` : "Borraste el entrenamiento.", {
        description: downgraded.length ? `Bajaste de nivel en: ${downgraded.join(", ")}` : undefined,
      });
      leaveTo("/home");
    });
  };

  return (
    <>
      <Button variant="plain" className="px-5 text-danger" onClick={() => setAsking(true)}>
        Borrar
      </Button>
      {/* Del doble toque en "Borrar" se ocupa la hoja: recién abierta no acepta toques. */}
      <ConfirmDanger
        open={asking}
        title="¿Borrar este entrenamiento?"
        description="Se borra de tu historial y se recalculan tus puntos."
        confirmLabel="Borrar entrenamiento"
        safeLabel="No borrar"
        pending={pending}
        onConfirm={remove}
        onClose={() => setAsking(false)}
      />
    </>
  );
}
