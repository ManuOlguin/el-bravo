"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Figure } from "@/src/components/game";
import { Button, Card, toast } from "@/src/components/ui";
import { orOffline } from "@/src/features/group/offline";
import { openSeasonResultsAction } from "@/src/server/actions/seasons";
import { DeliverySheet } from "./DeliverySheet";

type Season = { groupId: string; seasonId: string };

/** Las dos formas de entregar. `notes`: qué es cada una, debajo del botón. */
export function DeliveryButtons({ groupId, seasonId, notes = false, disabled }: Season & { notes?: boolean; disabled?: boolean }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  return (
    <>
      <Button size="lg" fullWidth disabled={disabled} onClick={() => setAsking(true)}>
        Entregar en la app
      </Button>
      {notes ? <p className="mt-2 text-ui-xs text-on-tone">Los premios de a uno y el podio.</p> : null}
      <Button variant="secondary" fullWidth disabled={disabled} className={notes ? "mt-3.5" : "mt-2.5"} onClick={() => router.push(`/group/${groupId}/season/${seasonId}/pdf`)}>
        Descargar los resultados en PDF
      </Button>
      {notes ? <p className="mt-2 text-ui-xs text-on-tone">Para una entrega en persona.</p> : null}
      <DeliverySheet groupId={groupId} seasonId={seasonId} open={asking} onClose={() => setAsking(false)} />
    </>
  );
}

/** Terminó y no se publicó. `publisherName`: el único admin, o `null` si hay varios. `opened`: alguno ya vio los resultados. */
export function ClosingModule({ groupId, seasonId, seasonName, isAdmin, publisherName, opened }: Season & { seasonName: string; isAdmin: boolean; publisherName: string | null; opened: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const see = () =>
    start(async () => {
      const r = await orOffline(openSeasonResultsAction(seasonId));
      if (r.ok) router.push(`/group/${groupId}/season/${seasonId}`);
      else toast.error(r.error);
    });
  return (
    <Card as="section" tone="blue" label={seasonName} className="game-season-low text-center">
      <span className="-mb-1 flex justify-center">
        <Figure pose="podium" />
      </span>
      <h2 className="font-title text-ui-lg text-balance break-words">Terminó {seasonName}</h2>
      {isAdmin ? (
        <>
          <p className="mt-1 mb-3.5 text-ui-sm text-on-tone">¿Cómo entregan los premios?</p>
          <DeliveryButtons groupId={groupId} seasonId={seasonId} notes disabled={pending} />
          <div className="mt-3.5 border-t border-fg/20 pt-2">
            <Button variant="plain" fullWidth pending={pending} onClick={see}>
              Ver los resultados
            </Button>
            {opened ? null : <p className="text-ui-xs text-on-tone">El grupo va a ver que los abriste.</p>}
          </div>
        </>
      ) : (
        <p className="mt-1 text-ui-sm text-on-tone">Los resultados todavía no se publicaron. Los publica {publisherName ?? "un admin"}.</p>
      )}
    </Card>
  );
}
