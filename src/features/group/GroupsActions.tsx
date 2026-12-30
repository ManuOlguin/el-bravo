"use client";

import { useState } from "react";
import { Button, Sheet } from "@/src/components/ui";
import { GroupCreateForm } from "./GroupCreateForm";
import { JoinGroupButton } from "./JoinGroupSheet";

/** Las dos formas de tener un grupo: crearlo o entrar con un código. */
export function GroupsActions({ timezone }: { timezone: string }) {
  const [creating, setCreating] = useState(false);
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(8.25rem,100%),1fr))] gap-2.5">
      <Button className="px-2" onClick={() => setCreating(true)}>
        Crear grupo
      </Button>
      <JoinGroupButton />
      <Sheet open={creating} onClose={() => setCreating(false)} title="Crear grupo">
        {creating && <GroupCreateForm timezone={timezone} inSheet />}
      </Sheet>
    </div>
  );
}
