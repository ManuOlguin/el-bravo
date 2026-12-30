"use client";
import { useState, useTransition } from "react";
import { ConfirmDanger, Sheet, SheetOption, toast } from "@/src/components/ui";
import { useCopyRoutine } from "@/src/features/routines-share/useCopyRoutine";
import { closeSheetThen } from "@/src/lib/nav/back";
import { deleteRoutineAction, setRoutineVisibilityAction } from "@/src/server/actions/routines";

const OFFLINE = "No pudimos conectarnos. Revisá tu conexión y probá de nuevo.";

type Props = {
  routine: { id: string; name: string; visibility: "private" | "public"; shareUrl: string | null };
  open: boolean;
  onClose(): void;
  /** En el detalle no va "Editar", que ya está a la vista. */
  edit?: boolean;
  isOwner?: boolean;
  onShare(): void;
  onDeleted(): void;
};

/** El menú ⋯ de una rutina, igual en la lista y en el detalle, con su confirmación de borrar. */
export function RoutineMenu({ routine, open, onClose, edit = true, isOwner = true, onShare, onDeleted }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [changing, startChange] = useTransition();
  const { pending: copying, copy } = useCopyRoutine();
  const isPublic = routine.visibility === "public";

  const changeVisibility = () =>
    startChange(async () => {
      try {
        const r = await setRoutineVisibilityAction(routine.id, isPublic ? "private" : "public");
        if (r.ok) toast.success(`${routine.name} ahora es ${isPublic ? "privada" : "pública"}`);
        else toast.error(r.error);
      } catch {
        toast.error(OFFLINE);
      }
    });

  const remove = () =>
    startDelete(async () => {
      try {
        const r = await deleteRoutineAction(routine.id);
        if (!r.ok) {
          toast.error(r.error);
          return;
        }
        toast.success(`Borraste ${routine.name}`);
        closeSheetThen(onDeleted);
      } catch {
        toast.error(OFFLINE);
      }
    });

  return (
    <>
      <Sheet open={open} onClose={onClose} title={routine.name}>
        {/* Los renglones traen su margen: así el texto queda a la altura del título. */}
        <div className="-mx-3">
          {isOwner && edit ? <SheetOption href={`/routines/${routine.id}/edit`}>Editar</SheetOption> : null}
          {isOwner ? (
            <SheetOption href={`/workout/new?routine=${routine.id}`} detail="Para un entrenamiento que ya hiciste">
              Registrar con esta rutina
            </SheetOption>
          ) : null}
          <SheetOption onClick={onShare}>Compartir</SheetOption>
          {isOwner ? (
            <>
              <SheetOption disabled={copying} onClick={() => copy(routine.id, `Duplicaste ${routine.name}`, onClose)}>
                Duplicar
              </SheetOption>
              <SheetOption
                disabled={changing}
                detail={isPublic ? "Solo la vas a ver vos" : "Cualquiera con cuenta la puede ver y copiar"}
                onClick={changeVisibility}
              >
                {isPublic ? "Hacer privada" : "Hacer pública"}
              </SheetOption>
              {/* El alto de abajo deja "Borrar" donde después cae el botón seguro de la confirmación. */}
              <div className="mt-2 pb-12">
                <SheetOption
                  danger
                  onClick={() => {
                    onClose();
                    setConfirming(true);
                  }}
                >
                  Borrar
                </SheetOption>
              </div>
            </>
          ) : null}
        </div>
      </Sheet>
      <ConfirmDanger
        open={confirming}
        title={`¿Borrar ${routine.name}?`}
        description="Se borra la rutina. Los entrenamientos que hiciste con ella quedan en tu historial."
        confirmLabel="Borrar rutina"
        safeLabel="No borrar"
        pending={deleting}
        onConfirm={remove}
        onClose={() => setConfirming(false)}
      />
    </>
  );
}
