"use client";
import type { ReactNode } from "react";
import { HiddenMedal, weekMarks, WeekRing, WeekStrip } from "@/src/components/game";
import { cn, Medal, whoName } from "@/src/components/ui";
import type { ScoringEffect } from "@/src/server/scoring/types";
import type { ViewRow } from "@/src/server/seasons/visibility";
import type { MaskedPlace } from "../types";
import { useCountUp } from "./motion";

/** Sobre el lima, los anillos y las marcas van en el verde oscuro del texto. */
const ON_LIME = "[--color-fg:var(--color-on-primary)] [--color-orange:var(--color-on-primary)]";

const Side = ({ row, points, goal, totalWeeks, rank }: { row: ViewRow; points: number; goal: number; totalWeeks: number; rank?: number }) => (
  <div data-lime={rank === undefined ? undefined : true} className="game-standing relative min-w-0 flex-1 flex-col justify-start !px-1.5 !py-3 !text-center">
    {rank === undefined ? null : <Medal rank={rank} size={40} className="!absolute -top-3 -left-2" />}
    <span className={cn(rank !== undefined && ON_LIME)}>
      <WeekRing who={row.who} days={row.weekDays} of={goal} size={56} />
    </span>
    <b className="block w-full truncate text-ui-sm">{whoName(row.who)}</b>
    <span className="font-number text-[length:min(1.5rem,7.5vw)] leading-none">
      {points}
      <span className="sr-only"> puntos</span>
    </span>
    <span aria-hidden className="text-ui-xs font-semibold">
      {row.weekDays} de {goal} {goal === 1 ? "día" : "días"}
    </span>
    <Weeks>
      <WeekStrip weeks={weekMarks({ weeksMet: row.weeksMet, totalWeeks })} />
    </Weeks>
  </div>
);

/** Si no entran en un renglón, las que bajan van centradas. */
const Weeks = ({ children }: { children: ReactNode }) => <span className="[&>span]:justify-center">{children}</span>;

const Text = ({ children }: { children: ReactNode }) => <p className="mt-2.5 text-center text-ui-md font-bold break-words">{children}</p>;

/** Tu lugar con los puntos tapados: vos contra quien tenés arriba (`chase`), o vos solo (`hidden`). Va sobre el azul. */
export function MaskedPlaceStep({ place, effect, goal }: { place: MaskedPlace; effect: ScoringEffect; goal: number }) {
  const { me, above, passed, totalWeeks } = place;
  const gained = effect.totalAfter - effect.totalBefore;
  const points = effect.totalBefore + useCountUp(gained);

  if (place.mode === "chase" && me.rank !== null) {
    return (
      <>
        <div className={cn("flex items-stretch gap-2 pt-2 pl-1", above ? null : "mx-auto max-w-44")}>
          <Side row={me} points={points} goal={goal} totalWeeks={totalWeeks} rank={me.rank} />
          {above && (
            <>
              <p className="flex shrink-0 flex-col items-center justify-center">
                <span aria-hidden={above.gap === 0} className="font-number text-ui-lg">
                  {above.gap || "="}
                </span>
                <span className="text-ui-xs font-semibold">{above.gap === 0 ? "empate" : above.gap === 1 ? "punto" : "puntos"}</span>
              </p>
              <Side row={above.row} points={above.row.points ?? me.points! + above.gap} goal={goal} totalWeeks={totalWeeks} />
            </>
          )}
        </div>
        {passed && <Text>Pasaste a {passed}.</Text>}
      </>
    );
  }

  const met = me.weeksMet.filter(Boolean).length;
  return (
    <div data-lime className="game-standing flex-col !px-2 !py-4 !text-center">
      <span className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5">
        <span className={ON_LIME}>
          <WeekRing who={me.who} days={me.weekDays} of={goal} size={64} />
        </span>
        <span className="flex flex-col items-center">
          <span className="font-number text-ui-xl">{points}</span>
          <span className="text-ui-sm font-bold">{points === 1 ? "punto tuyo" : "puntos tuyos"}</span>
        </span>
        <HiddenMedal size={56} label="Tu puesto está tapado" />
      </span>
      <span className="mt-1.5 text-ui-md font-bold">
        {me.weekDays} de {goal} {goal === 1 ? "día" : "días"} esta semana
      </span>
      <Weeks>
        <WeekStrip weeks={weekMarks({ weeksMet: me.weeksMet, totalWeeks })} />
      </Weeks>
      {met > 0 && (
        <span className="text-ui-sm font-semibold">
          {met} {met === 1 ? "semana cumplida" : "semanas cumplidas"} en esta temporada
        </span>
      )}
    </div>
  );
}
