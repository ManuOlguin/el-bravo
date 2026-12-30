"use client";

import { useState } from "react";
import { Button } from "@/src/components/ui";
import { InviteFriendsSheet } from "./InviteFriendsSheet";

/** Botón y hoja para invitar amigos a un grupo. */
export function InviteFriendsButton({ groupId, memberIds, label = "Invitar amigos" }: { groupId: string; memberIds: string[]; label?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <InviteFriendsSheet groupId={groupId} open={open} onClose={() => setOpen(false)} memberIds={memberIds} />
    </>
  );
}
