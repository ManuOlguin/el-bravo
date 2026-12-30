"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, ConfirmDanger, Sheet, SheetOption, toastResult } from "@/src/components/ui";
import { kickMemberAction } from "@/src/server/actions/groups";
import { orOffline } from "./offline";

/** Sacar a alguien. Con una temporada en curso, además, qué pasa con sus puntos. */
export function KickSheet({
  groupId,
  member,
  seasonActive,
  open,
  onClose,
}: {
  groupId: string;
  member: { userId: string; name: string };
  seasonActive: boolean;
  open: boolean;
  onClose(): void;
}) {
  const router = useRouter();
  const [annul, setAnnul] = useState(false);
  /** La segunda pregunta reemplaza a la primera: nunca hay dos hojas. */
  const [confirming, setConfirming] = useState(false);
  const [pending, start] = useTransition();

  function close() {
    setAnnul(false);
    setConfirming(false);
    onClose();
  }
  const kick = () =>
    start(async () => {
      if (!toastResult(await orOffline(kickMemberAction(groupId, member.userId, { disqualify: annul })))) return;
      close();
      router.refresh();
    });

  if (!seasonActive) {
    return (
      <ConfirmDanger
        open={open}
        onClose={close}
        title={`¿Expulsar a ${member.name}?`}
        description="Sale del grupo. Solo puede volver si un admin le manda una invitación."
        confirmLabel="Expulsar"
        safeLabel="No expulsar"
        pending={pending}
        onConfirm={kick}
      />
    );
  }
  return (
    <>
      <Sheet
        open={open && !confirming}
        // Al pasar a la segunda pregunta esta también avisa que se cerró: ahí no hay que salir.
        onClose={() => !confirming && close()}
        title={`¿Expulsar a ${member.name}?`}
      >
        <p className="text-ui-sm text-fg-muted">Solo puede volver si un admin le manda una invitación. ¿Qué pasa con sus puntos?</p>
        <div role="group" aria-label="Qué pasa con sus puntos" className="-mx-3 mt-2.5 grid grid-cols-1 gap-1">
          <SheetOption selected={!annul} disabled={pending} detail="Queda al final de la tabla, con la marca «Se fue»." onClick={() => setAnnul(false)}>
            Quedan como están
          </SheetOption>
          <SheetOption selected={annul} disabled={pending} detail="Sin puntos ni premios, y el grupo lo ve." onClick={() => setAnnul(true)}>
            Anularlos por trampa
          </SheetOption>
        </div>
        <Button variant="danger" fullWidth className="mt-4" pending={pending} onClick={annul ? () => setConfirming(true) : kick}>
          Expulsar
        </Button>
        <Button size="lg" fullWidth className="mt-6" disabled={pending} onClick={close}>
          No expulsar
        </Button>
      </Sheet>
      <ConfirmDanger
        open={open && confirming}
        onClose={() => setConfirming(false)}
        title={`¿Anular los puntos de ${member.name}?`}
        description="Sale del grupo sin puntos y sin premios, y en la tabla todos ven la marca «Descalificado»."
        confirmLabel="Anular y expulsar"
        safeLabel="No anular"
        pending={pending}
        onConfirm={kick}
      />
    </>
  );
}
