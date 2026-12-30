"use client";
import { useEffect, useRef, useState } from "react";
import { Button, cn } from "@/src/components/ui";
import { climbed, type CelebrationStep } from "../celebration";
import { BadgeProgressStep } from "./BadgeProgressStep";
import { BadgesStep } from "./BadgesStep";
import { CompleteStep } from "./CompleteStep";
import { PointsStep } from "./PointsStep";
import { RecordsStep } from "./RecordsStep";
import { SeasonStep } from "./SeasonStep";
import type { WorkoutNumbers } from "./types";
import { WeekStep } from "./WeekStep";

const isMilestone = (s: CelebrationStep) =>
  s.kind === "records" || s.kind === "badges" || (s.kind === "week" && (s.week?.justMet || s.rewards.length > 0)) || (s.kind === "season" && s.seasons.some((x) => climbed(x.effect)));

function Step({ step, summary, title }: { step: CelebrationStep; summary: WorkoutNumbers; title: string }) {
  switch (step.kind) {
    case "complete":
      return <CompleteStep step={step} summary={summary} title={title} />;
    case "points":
      return <PointsStep step={step} />;
    case "season":
      return <SeasonStep step={step} />;
    case "week":
      return <WeekStep step={step} />;
    case "records":
      return <RecordsStep step={step} />;
    case "badges":
      return <BadgesStep step={step} />;
    case "badgeProgress":
      return <BadgeProgressStep step={step} />;
  }
}

/**
 * El festejo: una pantalla por cada cosa que cambió, de a una, con "Continuar". "Saltar" va directo al resumen.
 * El fondo es el gris de siempre y el color va solo en la pieza de cada paso. Llena el alto de quien lo contiene.
 */
export function Celebration({ steps, summary, title, onDone }: { steps: CelebrationStep[]; summary: WorkoutNumbers; /** La rutina o la actividad: "Piernas". */ title: string; onDone(): void }) {
  const [index, setIndex] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const step = steps[index];
  const last = index === steps.length - 1;

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0;
    if (isMilestone(step)) navigator.vibrate?.([30, 60, 30]);
  }, [step]);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <div className="mx-auto flex min-h-13 w-full max-w-screen-sm shrink-0 items-center gap-3 px-4 pt-2">
        <ol aria-label={`Paso ${index + 1} de ${steps.length}`} className="flex flex-1 gap-[5px]">
          {steps.map((s, i) => (
            <li key={s.kind} aria-hidden="true" className={cn("h-2 flex-1 rounded-full", i <= index ? "bg-primary" : "bg-fg/30")} />
          ))}
        </ol>
        {!last && (
          <Button variant="plain" size="sm" className="px-1.5 text-fg-muted" onClick={onDone}>
            Saltar
          </Button>
        )}
      </div>
      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {/* `key` reinicia las animaciones en cada pantalla. */}
        <section key={index} className="mx-auto flex min-h-full w-full max-w-screen-sm flex-col">
          <Step step={step} summary={summary} title={title} />
        </section>
      </div>
      <div className="shrink-0 rounded-t-[26px] bg-surface-1 px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <Button size="lg" fullWidth className="mx-auto max-w-screen-sm" onClick={() => (last ? onDone() : setIndex(index + 1))}>
          {last ? "Ver resumen" : "Continuar"}
        </Button>
      </div>
    </div>
  );
}
