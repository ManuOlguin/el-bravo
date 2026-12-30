import { InlineNotice } from "@/src/components/ui";
import { Figure } from "@/src/components/game";
import { formatDuration } from "@/src/lib/time";
import type { CelebrationStep } from "../celebration";
import { formatCount } from "../format";
import { Rise, StepFrame } from "./StepFrame";
import type { WorkoutNumbers } from "./types";

export function CompleteStep({ step, summary, title }: { step: Extract<CelebrationStep, { kind: "complete" }>; summary: WorkoutNumbers; title: string }) {
  const facts = [
    { value: formatDuration(summary.durationMinutes), label: "duración", show: summary.durationMinutes > 0 },
    { value: String(summary.sets), label: summary.sets === 1 ? "serie" : "series", show: summary.sets > 0 },
    { value: String(summary.exercises), label: summary.exercises === 1 ? "ejercicio" : "ejercicios", show: summary.exercises > 0 },
    { value: formatCount(summary.volumeKg), label: "kilos", show: summary.volumeKg > 0 },
  ].filter((f) => f.show);
  return (
    <StepFrame
      title="¡Entrenamiento completo!"
      detail={step.workoutNumber ? `${title} · tu entrenamiento n.º ${step.workoutNumber}` : title}
      piece={
        <span className="tone-green mb-2.5 grid h-[168px] w-[168px] place-items-center rounded-[48px] shadow-[0_10px_0_var(--color-green-deeper)] [@media(max-height:700px)]:h-[120px] [@media(max-height:700px)]:w-[120px] [@media(max-height:700px)]:rounded-[34px]">
          <span className="[@media(max-height:700px)]:scale-75">
            <Figure pose="wave" size={124} />
          </span>
        </span>
      }
    >
      <Rise i={2} as="ul" className="flex flex-wrap gap-2">
        {facts.map((f) => (
          <li key={f.label} className="flex min-w-fit flex-1 flex-col items-center gap-0.5 rounded-[18px] bg-surface-1 px-1.5 py-3">
            <span className="font-number text-ui-lg whitespace-nowrap">{f.value}</span>
            <span className="text-ui-xs text-fg-muted">{f.label}</span>
          </li>
        ))}
      </Rise>
      {step.notice && (
        <Rise i={3} className="text-left">
          <InlineNotice>
            <b className="block text-ui-md font-semibold">{step.notice.title}</b>
            <span className="block text-ui-sm font-normal text-fg-muted">{step.notice.text}</span>
          </InlineNotice>
        </Rise>
      )}
    </StepFrame>
  );
}
