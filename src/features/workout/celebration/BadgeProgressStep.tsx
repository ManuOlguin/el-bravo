"use client";
import { ProgressBar } from "@/src/components/ui";
import { BadgeMedallion, missingLine } from "@/src/features/badges";
import type { BadgeChange } from "@/src/server/badges/types";
import type { CelebrationStep } from "../celebration";
import { formatCount } from "../format";
import { useAfter } from "./motion";
import { Rise, StepFrame } from "./StepFrame";

function ProgressRow({ change: c, index }: { change: BadgeChange; index: number }) {
  const target = c.nextThreshold ?? c.progressAfter;
  // La barra arranca en lo que había y se llena hasta lo de ahora.
  const filled = useAfter(500 + index * 160);
  return (
    <li className="flex flex-wrap items-center gap-3 py-2.5">
      <BadgeMedallion size={56} badge={{ iconKey: c.iconKey, level: c.levelAfter, progress: c.progressAfter, nextThreshold: c.nextThreshold }} />
      <div className="min-w-[min(100%,9rem)] flex-1">
        <p className="flex flex-wrap items-baseline justify-between gap-x-2">
          <b className="min-w-0 text-ui-md break-words">{c.name}</b>
          <span className="shrink-0 text-ui-sm font-bold">+{formatCount(c.progressAfter - c.progressBefore)}</span>
        </p>
        <div role="img" aria-label={`${formatCount(c.progressAfter)} de ${formatCount(target)}`} className="mt-1.5">
          <ProgressBar value={(filled ? c.progressAfter : c.progressBefore) / target} />
        </div>
        <p className="mt-1 text-ui-xs text-fg-muted">
          {missingLine(c)}
        </p>
      </div>
    </li>
  );
}

export function BadgeProgressStep({ step }: { step: Extract<CelebrationStep, { kind: "badgeProgress" }> }) {
  return (
    <StepFrame title="Cada vez más cerca" detail="Así avanzaron tus insignias">
      <Rise i={2} as="ul" className="rounded-card bg-surface-1 px-4 py-1.5 text-left">
        {step.changes.map((c, i) => (
          <ProgressRow key={c.code} change={c} index={i} />
        ))}
      </Rise>
    </StepFrame>
  );
}
