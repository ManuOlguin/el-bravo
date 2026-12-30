import Link from "next/link";
import { Scallop, whoName } from "@/src/components/ui";
import { awardBadge, awardDescription, type AwardData, type AwardWinner } from "./award";
import "./game.css";

export type AwardCardProps = {
  award: AwardData;
  /** Quién lo tiene ahora: "Va Nacho, con 17 días" o "Vas vos, con 17 días". */
  leader?: string;
  /** Solo en los resultados. Vacío dice "Sin ganador"; con empate van todos. */
  winners?: AwardWinner[];
};

/** Un premio. Va adentro de un `ul`. */
export function AwardCard({ award, leader, winners }: AwardCardProps) {
  const badge = awardBadge(award);
  return (
    <li className="flex items-center gap-[14px]">
      <span aria-hidden={!badge} className="game-award" data-honor={award.points === 0 || undefined}>
        <Scallop className="absolute inset-0 size-full" />
        {badge ? (
          <b className="relative font-number text-[14px]">
            {badge}
            <span className="sr-only"> {award.points === 1 ? "punto" : "puntos"}</span>
          </b>
        ) : null}
      </span>
      <span className="min-w-0 flex-1">
        <b className="block text-ui-sm">{award.name}</b>
        <span className="block text-ui-xs text-on-tone">{awardDescription(award, !!winners)}</span>
        {leader ? <span className="block text-ui-xs font-semibold">{leader}</span> : null}
        {winners?.length === 0 ? <span className="block text-ui-xs font-semibold">Sin ganador</span> : null}
        {winners?.map((w) => (
          <span key={w.who.id} className="flex flex-wrap items-center gap-x-[8px] text-ui-sm">
            {w.href ? (
              <Link href={w.href} className="inline-flex min-h-[44px] min-w-[44px] items-center font-semibold underline underline-offset-4">
                {whoName(w.who)}
              </Link>
            ) : (
              <span className="inline-flex min-h-[44px] items-center font-semibold">{whoName(w.who)}</span>
            )}
            <span className="text-ui-xs text-on-tone">{w.value}</span>
          </span>
        ))}
      </span>
    </li>
  );
}
