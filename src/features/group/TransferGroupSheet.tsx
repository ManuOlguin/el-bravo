"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ConfirmDanger, Sheet, SheetOption, toastResult } from "@/src/components/ui";
import { closeSheetThen } from "@/src/lib/nav/back";
import { toWho } from "@/src/lib/person";
import { transferGroupOwnershipAction } from "@/src/server/actions/groups";
import type { GroupDTO } from "@/src/server/groups/queries";
import { orOffline } from "./offline";

type Member = GroupDTO["members"][number];

export const memberName = (m: Member) => toWho({ id: m.userId, name: m.name }).name;

/** "¿A quién le pasás el grupo?". La usan salir del grupo y pasarlo sin salir. */
export function PickHeirSheet({ open, onClose, members, selectedId, onPick }: { open: boolean; onClose(): void; members: Member[]; selectedId?: string; onPick(m: Member): void }) {
  return (
    <Sheet open={open} onClose={onClose} title="¿A quién le pasás el grupo?">
      <div className="-mx-3 grid grid-cols-1 gap-1">
        {members.map((m) => (
          <SheetOption
            key={m.userId}
            selected={selectedId === undefined ? undefined : m.userId === selectedId}
            detail={m.role === "admin" ? "Admin" : undefined}
            onClick={() => onPick(m)}
          >
            {memberName(m)}
          </SheetOption>
        ))}
      </div>
    </Sheet>
  );
}

/** Pasar el grupo sin irse: a quién y una confirmación, porque solo esa persona lo puede devolver. */
export function TransferGroupSheet({ open, onClose, group, viewerId }: { open: boolean; onClose(): void; group: GroupDTO; viewerId: string }) {
  const router = useRouter();
  const [heir, setHeir] = useState<Member | null>(null);
  const [pending, start] = useTransition();
  const name = heir ? memberName(heir) : "";

  function close() {
    setHeir(null);
    onClose();
  }
  return (
    <>
      <PickHeirSheet
        open={open && !heir}
        // Al elegir, la confirmación la reemplaza: ese cierre no es para salir.
        onClose={() => !heir && close()}
        members={group.members.filter((m) => m.userId !== viewerId)}
        onPick={setHeir}
      />
      <ConfirmDanger
        open={open && !!heir}
        onClose={() => setHeir(null)}
        title={`¿Pasarle el grupo a ${name}?`}
        description={`Vas a seguir como admin. Solo ${name} te lo puede devolver.`}
        confirmLabel="Pasar el grupo"
        safeLabel="Quedármelo"
        pending={pending}
        onConfirm={() =>
          heir &&
          start(async () => {
            if (!toastResult(await orOffline(transferGroupOwnershipAction(group.id, heir.userId)))) return;
            close();
            closeSheetThen(() => router.refresh());
          })
        }
      />
    </>
  );
}
