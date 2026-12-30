"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { ConfirmDanger, toastResult } from "@/src/components/ui";
import { setMemberRoleAction } from "@/src/server/actions/groups";
import { orOffline } from "./offline";

/** Dejar de ser admin uno mismo. Se pregunta porque después no se puede deshacer solo. */
export function StepDownDialog({ open, onClose, groupId, viewerId }: { open: boolean; onClose(): void; groupId: string; viewerId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <ConfirmDanger
      open={open}
      onClose={onClose}
      title="¿Dejar de ser admin?"
      description="Seguís en el grupo. Para volver a serlo, te tiene que nombrar otro admin."
      confirmLabel="Dejar de ser admin"
      safeLabel="Seguir como admin"
      pending={pending}
      onConfirm={() =>
        start(async () => {
          if (!toastResult(await orOffline(setMemberRoleAction(groupId, viewerId, "member")))) return;
          onClose();
          router.refresh();
        })
      }
    />
  );
}
