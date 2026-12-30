"use client";
import { cn } from "@/src/components/ui";
import { Flame, WeekDays, weekDaysView } from "@/src/components/game";
import type { CelebrationStep, SeasonReward } from "../celebration";
import { useAfter } from "./motion";
import { Rise, StepFrame } from "./StepFrame";
import { rewardText, weekText } from "./week-text";

/** Lo que dio cumplir la semana, con su nombre: no son puntos del entrenamiento. */
function Rewards({ rewards }: { rewards: SeasonReward[] }) {
  return (
    <Rise i={3} as="ul" aria-label="Puntos de la semana" className="tone-orange rounded-card px-4 py-1.5 text-left">
      {rewards.flatMap((r) =>
        [
          { label: "Semana cumplida", points: r.points },
          { label: "Bono de temporada", points: r.bonus },
        ]
          .filter((x) => x.points > 0)
          .map((x) => (
            <li key={r.seasonId + x.label} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                <b className="block text-ui-sm break-words">{x.label}</b>
                <span className="block text-ui-xs break-words text-on-tone">{r.seasonName}</span>
              </span>
              <span className="shrink-0 font-number text-ui-lg">
                +{x.points}
                <span className="sr-only"> puntos</span>
              </span>
            </li>
          ))
      )}
    </Rise>
  );
}

export function WeekStep({ step: { week, rewards } }: { step: Extract<CelebrationStep, { kind: "week" }> }) {
  // Si se cumplió con este entrenamiento, el módulo se enciende un momento después.
  const met = useAfter(900) && (week ? week.justMet : rewards.some((r) => r.met));
  const { title, detail } = week ? weekText(week) : rewardText(rewards);
  const streak = week?.perfectStreak ?? 0;
  return (
    <StepFrame
      title={title}
      detail={detail}
      party={met}
      piece={
        streak > 0 ? (
          <p className="flex flex-col items-center gap-0.5 text-orange">
            <span className="flex items-center gap-2">
              <Flame size={76} />
              <span className="font-number text-[92px] leading-none">{streak}</span>
            </span>
            <span className="text-ui-sm font-semibold">{streak === 1 ? "semana seguida" : "semanas seguidas"}</span>
          </p>
        ) : week ? undefined : (
          <Flame size={76} />
        )
      }
    >
      {week && (
        <Rise i={2} as="section" aria-label="Tu semana" className={cn("rounded-card p-4", met || (!week.justMet && week.done >= week.goal) ? "tone-met" : "tone-orange")}>
          <WeekDays days={weekDaysView(week.days, week.today)} />
        </Rise>
      )}
      {rewards.length > 0 && <Rewards rewards={rewards} />}
    </StepFrame>
  );
}
