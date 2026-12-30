"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { PersonRow } from "@/src/components/game";
import { Button, ConfirmDanger, Sheet, toastResult } from "@/src/components/ui";
import { useLeaveTo } from "@/src/lib/nav/back";
import { toWho } from "@/src/lib/person";
import { leaveGroupAction } from "@/src/server/actions/groups";
import { defaultSuccessor, isGroupOwner } from "@/src/server/groups/permissions";
import type { GroupDTO } from "@/src/server/groups/queries";
import { orOffline } from "./offline";
import { PickHeirSheet } from "./TransferGroupSheet";

const LAST = "En las temporadas en curso quedás al final, con tus puntos y la marca «Se fue».";
const BACK = "Para volver vas a necesitar un código o una invitación.";

/** Salir del grupo. Si es tuyo, a quién pasa; si estás solo, el grupo se borra. */
export function LeaveGroupDialog({ open, onClose, group, viewerId, seasonActive }: { open: boolean; onClose(): void; group: GroupDTO; viewerId: string; seasonActive: boolean }) {
  const router = useRouter();
  const leaveTo = useLeaveTo();
  const [heirId, setHeirId] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [pending, start] = useTransition();
  const others = group.members.filter((m) => m.userId !== viewerId);
  const title = `¿Salir de ${group.name}?`;

  function close() {
    setPicking(false);
    setHeirId(null);
    onClose();
  }
  const leave = (opts: { successorId?: string; deleteIfAlone?: boolean }) =>
    start(async () => {
      if (toastResult(await orOffline(leaveGroupAction(group.id, opts)))) leaveTo("/groups");
      else router.refresh(); // cambió quién está: la próxima pregunta es la que corresponde
    });

  const chosen = others.find((m) => m.userId === heirId);
  const heir = chosen ?? defaultSuccessor(others);
  if (!heir || !isGroupOwner(group, viewerId)) {
    const alone = !heir;
    return (
      <ConfirmDanger
        open={open}
        onClose={close}
        title={title}
        description={alone ? "Sos el único miembro: si salís, el grupo se borra con todas sus temporadas." : seasonActive ? `${LAST} ${BACK}` : BACK}
        confirmLabel={alone ? "Salir y borrar el grupo" : "Salir del grupo"}
        safeLabel="Quedarme"
        pending={pending}
        onConfirm={() => leave({ deleteIfAlone: alone })}
      />
    );
  }
  return (
    <>
      <Sheet
        open={open && !picking}
        // Mientras elige a otra persona, esta hoja se cierra pero no se sale.
        onClose={() => !picking && close()}
        title={title}
      >
        <p className="text-ui-sm text-fg-muted">El grupo es tuyo. Si salís, pasa a:</p>
        <ul className="mt-2 rounded-2xl bg-well px-3">
          <PersonRow
            who={toWho({ id: heir.userId, name: heir.name, photoUrl: heir.photoUrl })}
            detail={chosen ? "La persona que elegiste" : heir.role === "admin" ? "Admin más antiguo" : "Miembro más antiguo"}
          />
        </ul>
        {others.length > 1 ? (
          <Button variant="plain" size="sm" fullWidth className="mt-1.5" disabled={pending} onClick={() => setPicking(true)}>
            Elegir a otra persona
          </Button>
        ) : null}
        {seasonActive ? <p className="mt-2 text-ui-xs text-fg-muted">{LAST}</p> : null}
        {/* Va siempre quien se ve acá: si se fue en el medio, el servidor avisa en vez de elegir a otra persona. */}
        <Button variant="danger" fullWidth className="mt-4" pending={pending} onClick={() => leave({ successorId: heir.userId })}>
          Salir y pasar el grupo
        </Button>
        <Button size="lg" fullWidth className="mt-6" disabled={pending} onClick={close}>
          Quedarme
        </Button>
      </Sheet>
      <PickHeirSheet
        open={open && picking}
        onClose={() => setPicking(false)}
        members={others}
        selectedId={heir.userId}
        onPick={(m) => {
          setHeirId(m.userId);
          setPicking(false);
        }}
      />
    </>
  );
}
