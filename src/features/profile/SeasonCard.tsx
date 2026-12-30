import { Card, Icon, Medal } from "@/src/components/ui";
import type { SeasonTogether } from "./data";
import { formatInt } from "@/src/features/stats/format";

/** Tu lugar en una temporada en curso. Si el modo de la temporada tapa el puesto o los puntos, solo dice cuál es. */
export function SeasonCard({ season }: { season: SeasonTogether }) {
  const { rank, points } = season.viewer;
  const shown = rank !== null && points !== null;
  return (
    <Card tone="blue" href={`/group/${season.groupId}`}>
      <div className="flex flex-wrap items-center gap-3">
        {shown ? <Medal rank={rank} size={52} /> : null}
        <div className="min-w-[min(7rem,100%)] flex-1">
          <h2 className="font-title text-ui-md break-words">{season.groupName}</h2>
          <p className="text-ui-sm text-on-tone">{season.seasonName}</p>
          {shown ? (
            <p className="text-ui-sm text-on-tone">
              {rank}.º de {season.total}
            </p>
          ) : null}
        </div>
        {shown ? (
          <p className="font-number text-ui-lg">
            <span className="sr-only">Puntos: </span>
            {formatInt(points)}
          </p>
        ) : null}
        <Icon name="chevron-right" size={20} className="shrink-0 text-on-tone max-[359px]:hidden" />
      </div>
    </Card>
  );
}
