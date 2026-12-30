"use client";
import { BottomSlot } from "@/src/components/shell/BottomStack";
import { Button, cn, Icon, InlineNotice, PageHeader } from "@/src/components/ui";
import { plural } from "@/src/lib/plural";
import type { AiImportResult } from "./ai-draft";
import { omittedText } from "./multi";

/** Varias rutinas en una importación (3b): elegir cuáles importar. Todas arrancan marcadas. */
export function RoutinesFound({
  result,
  selected,
  onChange,
  onBack,
  onContinue,
}: {
  result: AiImportResult;
  selected: boolean[];
  onChange(selected: boolean[]): void;
  onBack(): void;
  onContinue(): void;
}) {
  const count = selected.filter(Boolean).length;
  return (
    <>
      <PageHeader title={`Encontramos ${result.routines.length} rutinas`} parent="/routines" onBack={onBack} />
      <div className="grid grid-cols-1 gap-3">
        <p className="text-ui-sm text-fg-muted">Elegí cuáles importar. Los ejercicios los revisás una sola vez para todas.</p>
        {result.omittedCount > 0 ? <InlineNotice>{omittedText(result.omittedCount)}</InlineNotice> : null}
        <ul className="grid grid-cols-1 gap-2" aria-label="Rutinas encontradas">
          {result.routines.map((r, i) => {
            const on = selected[i] ?? false;
            return (
              <li key={i}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => onChange(selected.map((v, j) => (j === i ? !v : v)))}
                  className="flex min-h-16 w-full items-center gap-[12px] rounded-card bg-surface-1 px-[16px] py-2.5 text-left active:brightness-110"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-ui-md font-bold break-words">{r.parsed.name}</span>
                    <span className="block text-ui-xs text-fg-muted">{plural(r.parsed.exercises.length, "ejercicio", "ejercicios")}</span>
                  </span>
                  <span aria-hidden="true" className={cn("grid h-[32px] w-[32px] shrink-0 place-items-center rounded-[10px]", on ? "bg-primary text-on-primary" : "bg-well")}>
                    {on ? <Icon name="check" size={20} /> : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <Button variant="plain" fullWidth onClick={onBack}>
          Volver al paso anterior
        </Button>
      </div>
      <BottomSlot slot="save">
        <Button fullWidth size="lg" disabled={count === 0} onClick={onContinue}>
          Revisar {plural(count, "rutina", "rutinas")}
        </Button>
      </BottomSlot>
    </>
  );
}
