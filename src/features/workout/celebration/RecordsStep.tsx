import { Icon, Scallop } from "@/src/components/ui";
import { moreRecords, recordsTitle, type CelebrationStep } from "../celebration";
import { formatKg } from "../format";
import type { NewRecord } from "../types";
import { Rise, StepFrame } from "./StepFrame";

const mark = (r: NewRecord) => `${formatKg(r.weightKg)} kg${r.reps ? ` × ${r.reps}` : ""}`;
const more = (r: NewRecord) => `+${formatKg(r.weightKg - r.previousKg)} kg`;

export function RecordsStep({ step: { records, total } }: { step: Extract<CelebrationStep, { kind: "records" }> }) {
  const only = total === 1 ? records[0] : null;
  const rest = moreRecords(total, records.length);
  return (
    <StepFrame
      title={recordsTitle(total)}
      detail={only?.exerciseName}
      party
      piece={
        <span className="relative grid h-[156px] w-[156px] place-items-center text-on-medal [--medal-edge:var(--color-gold-edge)] [--medal-face:var(--color-gold)]">
          <Scallop face={38} className="absolute inset-0 h-full w-full" />
          <Icon name="arrow-up" size={72} className="relative" />
        </span>
      }
    >
      <Rise i={2} as="ul" className="rounded-card bg-surface-1 px-4 py-2 text-left">
        {only ? (
          <li className="py-1.5 text-center">
            <p className="font-number text-ui-xl">{mark(only)}</p>
            <p className="mt-0.5 text-ui-sm text-fg-muted">antes, {formatKg(only.previousKg)} kg</p>
            <p className="mt-1.5 text-ui-md font-bold text-gold">{more(only)}</p>
          </li>
        ) : (
          records.map((r) => (
            <li key={r.exerciseId} className="flex flex-wrap items-center justify-between gap-x-3 py-2">
              <span className="min-w-[min(100%,7rem)] flex-1">
                <b className="block text-ui-sm break-words">{r.exerciseName}</b>
                <span className="block text-ui-xs text-fg-muted">antes, {formatKg(r.previousKg)} kg</span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block font-number text-ui-md">{mark(r)}</span>
                <span className="block text-ui-xs font-bold text-gold">{more(r)}</span>
              </span>
            </li>
          ))
        )}
        {rest && <li className="py-2 text-center text-ui-sm text-fg-muted">{rest}</li>}
      </Rise>
    </StepFrame>
  );
}
