"use client";

import { useState } from "react";
import { Sheet, SheetOption } from "@/src/components/ui";
import { CloseSeasonDialog } from "@/src/features/season/season-dialogs";
import type { SeasonSummary } from "@/src/features/season/types";
import type { EditableSeason } from "./panel-state";

export type GroupMenuSeasons = {
  /** La que está en juego: se puede cerrar antes de tiempo. */
  active: SeasonSummary | null;
  editable: EditableSeason[];
  hasCurrent: boolean;
};

/** "Opciones del grupo". Solo para admins. */
export function GroupMenu({ open, onClose, groupId, seasons, isOwner }: { open: boolean; onClose(): void; groupId: string; seasons: GroupMenuSeasons; isOwner: boolean }) {
  const [closing, setClosing] = useState(false);
  const { active, editable, hasCurrent } = seasons;
  return (
    <>
      <Sheet open={open} onClose={onClose} title="Opciones del grupo">
        <div className="grid grid-cols-1 gap-1">
          {editable.map(({ label, season }) => (
            <SheetOption key={season.id} href={`/group/${groupId}/season/${season.id}/edit`} detail={season.name}>
              {label}
            </SheetOption>
          ))}
          <SheetOption href={`/group/${groupId}/season/new`} detail={hasCurrent ? "Empieza cuando termine esta" : undefined}>
            Nueva temporada
          </SheetOption>
          {active ? (
            <SheetOption detail="Antes de la fecha de fin" onClick={() => setClosing(true)}>
              Cerrar la temporada ahora
            </SheetOption>
          ) : null}
          <SheetOption href={`/group/${groupId}/settings`} detail={isOwner ? "Nombre, foto, quién invita y borrarlo" : "Nombre, foto y quién invita"}>
            Editar el grupo
          </SheetOption>
        </div>
      </Sheet>
      {active ? <CloseSeasonDialog open={closing} onClose={() => setClosing(false)} seasonId={active.id} resultsReveal={active.resultsReveal} /> : null}
    </>
  );
}
