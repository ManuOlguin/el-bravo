import { BadgeMedallion } from "@/src/features/badges";
import type { CelebrationStep } from "../celebration";
import { Rise, StepFrame } from "./StepFrame";

/** Las insignias que ganaste o que subieron de nivel, todas en la misma pantalla. */
export function BadgesStep({ step: { changes } }: { step: Extract<CelebrationStep, { kind: "badges" }> }) {
  const only = changes.length === 1 ? changes[0] : null;
  const allNew = changes.every((c) => c.levelBefore === 0);
  return (
    <StepFrame
      title={only ? (allNew ? "¡Insignia nueva!" : "¡Subiste de nivel!") : allNew ? `¡${changes.length} insignias nuevas!` : `¡Subieron ${changes.length} insignias!`}
      detail={only ? `${only.name}, nivel ${only.levelAfter} de ${only.maxLevel}` : undefined}
      party
      piece={
        <span className="flex flex-wrap justify-center gap-3">
          {changes.map((c) => (
            <BadgeMedallion
              key={c.code}
              size={only ? 160 : changes.length > 2 ? 72 : 112}
              badge={{ iconKey: c.iconKey, level: c.levelAfter, progress: c.progressAfter, nextThreshold: c.nextThreshold }}
            />
          ))}
        </span>
      }
    >
      {!only && (
        <Rise i={2} as="ul" aria-label="Las que subieron" className="rounded-card bg-surface-1 px-4 py-1.5 text-left">
          {changes.map((c) => (
            <li key={c.code} className="py-2">
              <b className="block text-ui-md break-words">{c.name}</b>
              <span className="block text-ui-sm font-semibold text-primary">{c.levelBefore === 0 ? "Insignia nueva" : `Nivel ${c.levelAfter} de ${c.maxLevel}`}</span>
            </li>
          ))}
        </Rise>
      )}
    </StepFrame>
  );
}
