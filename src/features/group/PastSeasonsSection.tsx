import Link from "next/link";
import { Card, Icon, Medal, Section } from "@/src/components/ui";
import { formatSeasonRange } from "@/src/features/season/format";
import { wonBy } from "@/src/features/season/winners";
import type { PastSeasonSummary } from "./page-data";

/** Las temporadas ya publicadas, con quién ganó y tu puesto. Sin ninguna no se dibuja. */
export function PastSeasonsSection({ groupId, seasons }: { groupId: string; seasons: PastSeasonSummary[] }) {
  if (!seasons.length) return null;
  return (
    <Section title="Temporadas anteriores">
      <Card tone="blue" className="game-season-low py-2">
        <ul className="grid grid-cols-1 gap-1">
          {seasons.map((s) => (
            <li key={s.id}>
              <Link href={`/group/${groupId}/season/${s.id}`} aria-label={`Ver la tabla de ${s.name}`} className="flex min-h-14 items-center gap-3 rounded-2xl">
                <Medal rank={s.winners.length ? (s.myRank ?? 0) : 0} size={40} />
                <span className="min-w-0 flex-1">
                  <b className="block text-ui-sm break-words">{s.name}</b>
                  <span className="block text-ui-xs text-on-tone">{`${formatSeasonRange(s.startDate, s.endDate)} · ${wonBy(s.winners)}`}</span>
                </span>
                <Icon name="chevron-right" size={18} className="shrink-0 text-on-tone" />
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </Section>
  );
}
