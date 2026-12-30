"use client";
import { Button, IconButton, cn } from "@/src/components/ui";
import { MAX_DROPS, type DropStep } from "@/src/lib/sets";
import { SetNumberField } from "./SetNumberField";
import { logColumns, setColumns, setField } from "./set-row-style";
import { blankDrop } from "./state";

/** Las bajadas de un dropset, debajo de su serie y en las mismas columnas. */
export function DropRows({
  setLabel,
  exerciseName,
  measure,
  tracksWeight,
  drops,
  previous,
  log = false,
  onChange,
}: {
  /** Lo que muestra la fila de la serie: "D". */
  setLabel: string;
  exerciseName: string;
  measure: "reps" | "duration";
  tracksWeight: boolean;
  drops: DropStep[];
  previous?: DropStep[];
  /** Al registrar: sin la columna de la vez pasada, y la cruz va adelante. */
  log?: boolean;
  onChange(drops: DropStep[]): void;
}) {
  const main = measure === "duration" ? "durationSeconds" : "reps";
  const mainLabel = measure === "duration" ? "Segundos" : "Repeticiones";
  return (
    <div className="pb-1">
      {drops.map((d, i) => {
        const of = `bajada ${i + 1} de la serie ${setLabel} de ${exerciseName}`;
        const patch = (p: Partial<DropStep>) => onChange(drops.map((x, j) => (j === i ? { ...x, ...p } : x)));
        const remove = <IconButton label={`Quitar la ${of}`} icon="close" className="w-full min-w-0 text-fg-muted" onClick={() => onChange(drops.filter((_, j) => j !== i))} />;
        return (
          <div key={i} className={log ? cn(logColumns, "mt-1.5") : setColumns}>
            {log ? (
              remove
            ) : (
              <>
                <span aria-hidden="true" className="text-center text-ui-sm text-fg-muted">
                  ↳
                </span>
                <span className="ml-1 text-ui-sm break-words text-fg-muted">Bajada {i + 1}</span>
              </>
            )}
            {tracksWeight ? (
              <SetNumberField
                label={`Kilos, ${of}`}
                decimals
                value={d.weightKg}
                placeholder={previous?.[i]?.weightKg}
                onChange={(weightKg) => patch({ weightKg })}
                className={setField()}
              />
            ) : (
              <NoWeight />
            )}
            <SetNumberField
              label={`${mainLabel}, ${of}`}
              value={d[main]}
              placeholder={previous?.[i]?.[main]}
              onChange={(v) => patch({ [main]: v })}
              className={setField()}
            />
            {!log && remove}
          </div>
        );
      })}
      {drops.length < MAX_DROPS && (
        <Button
          variant="plain"
          size="sm"
          fullWidth
          icon="plus"
          aria-label={`Agregar una bajada a la serie ${setLabel} de ${exerciseName}`}
          onClick={() => onChange([...drops, blankDrop()])}
        >
          Bajada
        </Button>
      )}
    </div>
  );
}

/** En lugar del campo de kilos, en un ejercicio sin peso. */
export function NoWeight() {
  return (
    <span className="text-center text-ui-md text-fg-muted">
      <span aria-hidden="true">—</span>
      <span className="sr-only">Sin kilos</span>
    </span>
  );
}
