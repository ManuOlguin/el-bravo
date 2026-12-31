import { setLabels, upNextText, type PreviousSetLike } from "../format";
import type { ExerciseDraft, SetDraft } from "../state";

/** Arriba del descanso de una ronda: la serie que viene, que puede ser de otro ejercicio. La letra tiene tope: el pie no tiene que tapar las series. */
export function UpNext({ exercise: e, set, previous }: { exercise: ExerciseDraft; set: SetDraft; previous?: PreviousSetLike[] }) {
  const index = e.sets.indexOf(set);
  const value = upNextText(set, previous?.[index]);
  return (
    <p data-up-next className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[length:min(var(--text-ui-sm),18px)]">
      <span className="text-fg-muted">Sigue</span>
      <span className="grid min-h-[30px] min-w-[30px] shrink-0 place-items-center rounded-[10px] bg-fg/16 px-1 font-number text-[length:min(var(--text-ui-xs),16px)]">{setLabels(e.sets)[index]}</span>
      <b className="min-w-[min(100%,6rem)] flex-1 break-words">{e.exercise.name}</b>
      {value ? <span className="font-number whitespace-nowrap">{value}</span> : null}
    </p>
  );
}
