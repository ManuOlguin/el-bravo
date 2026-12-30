"use client";
import { useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { toast } from "@/src/components/ui";
import { refreshCatalogIfLoaded } from "@/src/features/exercises/useExerciseCatalog";
import { closeSheetThen, useArrow } from "@/src/lib/nav/back";
import { copyRoutineAction } from "@/src/server/actions/routines";

/** Copia (de otra persona) o duplica (propia) y se queda en la pantalla: el mensaje ofrece "Ver". */
export function useCopyRoutine() {
  const router = useRouter();
  const [pending, start] = useTransition();
  // El mensaje sigue a la vista si cambiás de pantalla: con cambios sin guardar en la nueva, "Ver" pregunta igual que la flecha.
  const target = useRef("");
  const goToTarget = useArrow("/routines", () => closeSheetThen(() => router.push(target.current)));
  const openCopy = (copyId: string) => {
    target.current = `/routines/${copyId}`;
    goToTarget();
  };
  const copy = (routineId: string, message: string, onCopied?: (copyId: string) => void) =>
    start(async () => {
      try {
        const r = await copyRoutineAction(routineId);
        if (!r.ok) {
          toast.error(r.error);
          return;
        }
        const copyId = r.data.routineId;
        toast.success(message, { action: { label: "Ver", onClick: () => openCopy(copyId) } });
        onCopied?.(copyId);
        router.refresh();
        // La copia puede haber creado ejercicios propios.
        refreshCatalogIfLoaded();
      } catch {
        toast.error("No pudimos conectarnos. Revisá tu conexión y probá de nuevo.");
      }
    });
  return { pending, copy };
}
