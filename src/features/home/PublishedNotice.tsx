"use client";

import { useSyncExternalStore } from "react";
import { Card, LinkButton, Medal } from "@/src/components/ui";
import { plural } from "@/src/lib/plural";
import type { HomePublishedSeason } from "./queries";

const keyOf = (seasonId: string) => `elbravo:season-results-seen:${seasonId}`;

function wasSeen(seasonId: string): boolean {
  try {
    return window.localStorage.getItem(keyOf(seasonId)) !== null;
  } catch {
    return true; // sin storage no se podría apagar: mejor no mostrarlo
  }
}
function markSeen(seasonId: string) {
  try {
    window.localStorage.setItem(keyOf(seasonId), "1");
  } catch {
    // sin storage no se muestra
  }
}
function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

/** En el servidor cuenta como visto, para que no parpadee. */
function Notice({ season: s }: { season: HomePublishedSeason }) {
  const seen = useSyncExternalStore(subscribe, () => wasSeen(s.seasonId), () => true);
  if (seen) return null;
  const title = `${s.seasonName} ya tiene podio`;
  return (
    <Card as="section" label={title} tone="blue">
      <div className="flex flex-wrap items-center gap-3">
        {/* Es un dibujo: no dice en qué puesto saliste. */}
        <span aria-hidden="true" className="flex">
          <Medal rank={1} size={48} />
        </span>
        <div className="min-w-[min(100%,7rem)] flex-1">
          <p className="font-title text-ui-md">{title}</p>
          <p className="text-ui-sm text-on-tone">
            {plural(s.people, "persona", "personas")}, {plural(s.weeks, "semana", "semanas")}
          </p>
        </div>
        <LinkButton href={`/group/${s.groupId}/season/${s.seasonId}`} variant="secondary" size="sm" aria-label={`Ver los resultados de ${s.seasonName}`} onClick={() => markSeen(s.seasonId)}>
          Ver
        </LinkButton>
      </div>
    </Card>
  );
}

/** "Primavera 26 ya tiene podio", hasta que tocás "Ver" en este dispositivo o pasan 14 días. */
export function PublishedNotice({ seasons }: { seasons: HomePublishedSeason[] }) {
  return seasons.map((s) => <Notice key={s.seasonId} season={s} />);
}
