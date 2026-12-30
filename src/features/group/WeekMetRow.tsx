import { Flame } from "@/src/components/game";
import { Avatar, Card, whoName, type Who } from "@/src/components/ui";
import type { GroupFeedItem } from "./page-data";

/** Alguien cumplió su semana: una fila de Actividad, aparte del entrenamiento con el que la cumplió. */
export function WeekMetRow({ who, week }: { who: Who; week: NonNullable<GroupFeedItem["week"]> }) {
  const { met, points, bonus } = week;
  const what = met ? (who.you ? "Cumpliste tu semana" : "Cumplió su semana") : who.you ? "Sumaste un bono de temporada" : "Sumó un bono de temporada";
  // Cumplida, el número es lo que dio la semana, y el bono va nombrado aparte.
  const amount = met ? points : bonus;
  return (
    <Card as="li" tone="orange" className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span aria-hidden className="flex">
        <Avatar who={who} size="md" />
      </span>
      <div className="min-w-[min(100%,8rem)] flex-1">
        <b className="block text-ui-sm break-words">{whoName(who)}</b>
        <span className="flex items-center gap-1 text-ui-sm">
          <Flame size={18} />
          {what}
        </span>
        {met && bonus ? <span className="block text-ui-xs text-on-tone">Bono de temporada: +{bonus}</span> : null}
      </div>
      {amount ? (
        <p className="ml-auto text-right">
          <span className="block font-number text-ui-lg">+{amount}</span>
          <span className="sr-only"> puntos en </span>
          <span className="block text-ui-xs text-on-tone">{week.seasonName}</span>
        </p>
      ) : null}
    </Card>
  );
}
