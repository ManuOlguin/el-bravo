import { BadgeRing, part, RankName, rankName } from "@/src/features/badges";
import type { CelebrationStep } from "../celebration";
import { Rise, StepFrame } from "./StepFrame";

/** Las insignias que ganaste o que subieron de rango, todas en la misma pantalla. */
export function BadgesStep({ step: { changes } }: { step: Extract<CelebrationStep, { kind: "badges" }> }) {
  const only = changes.length === 1 ? changes[0] : null;
  const allNew = changes.every((c) => c.levelBefore === 0);
  return (
    <StepFrame
      title={only ? (allNew ? "¡Insignia nueva!" : "¡Subiste de rango!") : allNew ? `¡${changes.length} insignias nuevas!` : `¡Subieron ${changes.length} insignias!`}
      detail={only ? `${only.name}, ${rankName(only.levelAfter)}` : undefined}
      party
      piece={
        <span className="flex flex-wrap justify-center gap-3">
          {changes.map((c) => (
            <BadgeRing
              key={c.code}
              size={only ? 160 : changes.length > 2 ? 72 : 112}
              iconKey={c.iconKey}
              level={c.levelAfter}
              progress={part(c.progressAfter, c.floor, c.nextThreshold)}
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
              <RankName level={c.levelAfter} className="text-ui-sm!" />
            </li>
          ))}
        </Rise>
      )}
    </StepFrame>
  );
}
