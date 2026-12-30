"use client";
import { Scallop, cn } from "@/src/components/ui";
import type { CelebrationStep } from "../celebration";
import { useCountUp } from "./motion";
import { Rise, StepFrame } from "./StepFrame";

function Breakdown({ rows, label }: { rows: { label: string; points: number }[]; label: string }) {
  return (
    <ul aria-label={label} className="flex flex-wrap gap-[5px]">
      {rows.map((r, i) => (
        <li
          key={r.label}
          aria-label={`${r.label}, ${r.points} puntos`}
          className="min-w-min animate-rise-in motion-reduce:animate-none"
          style={{ flexGrow: r.points, flexBasis: 0, animationDelay: `${700 + i * 130}ms` }}
        >
          <span className="grid min-h-11 place-items-center rounded-[14px] bg-primary px-2 font-number text-ui-lg text-on-primary">
            {r.points}
          </span>
          <span className="mt-1 block text-center text-ui-xs leading-tight text-fg-muted">{r.label}</span>
        </li>
      ))}
    </ul>
  );
}

export function PointsStep({ step }: { step: Extract<CelebrationStep, { kind: "points" }> }) {
  const shown = useCountUp(step.total);
  const many = step.seasons.length > 1;
  // Con varias temporadas el desglose que se ve es el de la primera; las demás van en la lista.
  const rows = step.seasons[0].rows;
  return (
    <StepFrame
      title="Sumaste puntos"
      detail={many ? `En tus ${step.seasons.length} temporadas` : `En ${step.seasons[0].effect.seasonName}`}
      piece={
        <div className="relative grid h-[176px] w-[176px] place-items-center text-primary-high [--medal-edge:var(--color-forest)] [--medal-face:var(--color-green-deeper)]">
          <Scallop face={39} className="absolute inset-0 h-full w-full" />
          <p className="relative">
            <span className="sr-only">+{step.total} puntos</span>
            {/* La cifra es parte de la moneda: se mide con ella. */}
            <span aria-hidden="true" className={cn("block font-number", step.total > 99 ? "text-[46px]/none" : "text-[60px]/none")}>
              +{shown}
            </span>
            <span aria-hidden="true" className="block text-[13px] font-bold">
              puntos
            </span>
          </p>
        </div>
      }
    >
      {many && (
        <Rise i={2} as="ul" aria-label="Puntos por temporada" className="tone-blue rounded-card px-4 py-1.5 text-left">
          {step.seasons.map(({ effect: e }) => (
            <li key={e.seasonId} className="flex items-center justify-between gap-3 py-2">
              <span className="min-w-0">
                <b className="block text-ui-sm break-words">{e.seasonName}</b>
                <span className="block text-ui-xs break-words text-on-tone">{e.groupName}</span>
              </span>
              <span className="shrink-0 font-number text-ui-lg">+{e.activityPoints}</span>
            </li>
          ))}
        </Rise>
      )}
      {rows.length > 0 && (
        <Rise i={2} className="rounded-card bg-surface-1 p-2.5">
          <Breakdown rows={rows} label={many ? `De dónde salen los puntos en ${step.seasons[0].effect.seasonName}` : "De dónde salen los puntos"} />
        </Rise>
      )}
    </StepFrame>
  );
}
