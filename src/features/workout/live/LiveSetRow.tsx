"use client";
import { useEffect, useRef, useState } from "react";
import { Icon, Sheet, cn } from "@/src/components/ui";
import { DropRows, NoWeight } from "../DropRows";
import { setText, type PreviousSetLike } from "../format";
import { SetHistoryList } from "../SetHistoryList";
import { SetHoldZone } from "../SetHoldZone";
import { SetKindSheet } from "../SetKindSheet";
import { SetNumberField } from "../SetNumberField";
import { heldRow, rowTone, setColumns, setField } from "../set-row-style";
import type { ExerciseDraft, SetDraft } from "../state";

/** Los rótulos de las columnas. La letra crece solo hasta donde no se pisan. */
export function LiveSetHeader({ measure }: { measure: "reps" | "duration" }) {
  return (
    <div aria-hidden="true" className={cn(setColumns, "text-[length:min(var(--text-ui-xs),15px)] leading-tight text-fg-muted")}>
      <span />
      <span className="ml-1 min-w-0 [overflow-wrap:anywhere]">Vez pasada</span>
      <span className="text-center">Kilos</span>
      <span className="text-center">{measure === "duration" ? "Seg." : "Reps"}</span>
      <span />
    </div>
  );
}

/** Una serie del entrenamiento en vivo. Un toque en el tilde la da por hecha; el número abre su hoja y la vez pasada, su historial; mantener apretado cualquiera de los dos abre la hoja. */
export function LiveSetRow({
  label,
  exercise,
  routineName,
  set,
  previous,
  alt,
  state,
  missing,
  onChange,
  onToggle,
  onRemove,
}: {
  /** Lo que muestra la fila: "W", "1", "2". La hoja y los avisos la nombran igual. */
  label: string;
  exercise: ExerciseDraft;
  routineName?: string;
  set: SetDraft;
  previous?: PreviousSetLike;
  /** El otro fondo de las normales seguidas. */
  alt: boolean;
  state: "pending" | "next" | "done";
  /** Se tocó el tilde y no se sabe cuánto fue. */
  missing?: "reps" | "durationSeconds";
  onChange(patch: Partial<Omit<SetDraft, "key">>): void;
  onToggle(): void;
  onRemove(): void;
}) {
  const [sheet, setSheet] = useState<"kind" | "history" | null>(null);
  // Las hojas se montan recién con el primer toque: una rutina puede tener decenas de series.
  const [mounted, setMounted] = useState({ kind: false, history: false });
  const [pressing, setPressing] = useState(false);
  const mainRef = useRef<HTMLInputElement>(null);
  const { name, measureType, tracksWeight } = exercise.exercise;
  const main = measureType === "duration" ? "durationSeconds" : "reps";
  const of = `serie ${label} de ${name}`;
  const done = state === "done";
  // En un dropset, las bajadas de la última vez se ven en sus propias filas.
  const last = previous ? setText({ ...previous, drops: [] }) : "—";
  const field = setField({ done });

  useEffect(() => {
    if (missing) mainRef.current?.focus();
  }, [missing]);

  const open = (which: "kind" | "history") => {
    setMounted((m) => ({ ...m, [which]: true }));
    setSheet(which);
  };
  const lastClass = "ml-1 min-h-12 min-w-0 content-center text-left text-ui-sm leading-tight break-words text-fg-muted";

  return (
    <li className={cn("rounded-key", pressing ? cn(heldRow, "ring-3") : state === "next" || missing ? "bg-surface-3 ring-2 ring-primary/70" : rowTone(set.kind, alt))}>
      <div className={setColumns}>
        <SetHoldZone onHold={() => open("kind")} onPressing={setPressing} className="col-span-2 -my-1.5 -mr-[5px] -ml-4 grid grid-cols-subgrid items-center py-1.5 pr-[5px] pl-4">
          <button type="button" aria-label={`Tipo de la ${of}`} aria-haspopup="dialog" onClick={() => open("kind")} className="h-12 w-11 justify-self-center rounded-xl font-number text-ui-sm">
            {label}
          </button>
          {set.routineSetId ? (
            <button type="button" aria-label={`Vez pasada, ${last}. Ver historial de la ${of}`} aria-haspopup="dialog" onClick={() => open("history")} className={lastClass}>
              {last}
            </button>
          ) : (
            <span className={lastClass}>
              <span className="sr-only">Vez pasada: </span>
              {last}
            </span>
          )}
        </SetHoldZone>
        {tracksWeight ? (
          <SetNumberField label={`Kilos, ${of}`} decimals value={set.weightKg} placeholder={previous?.weightKg} onChange={(weightKg) => onChange({ weightKg })} className={field} />
        ) : (
          <NoWeight />
        )}
        <SetNumberField
          label={`${main === "reps" ? "Repeticiones" : "Segundos"}, ${of}`}
          value={set[main]}
          placeholder={previous?.[main]}
          invalid={!!missing}
          inputRef={mainRef}
          onChange={(v) => onChange({ [main]: v })}
          className={field}
        />
        <button
          type="button"
          aria-pressed={done}
          aria-label={`Serie ${label} de ${name} hecha`}
          data-pressed={done || undefined}
          onClick={() => {
            onToggle();
            // Tocar otra vez sin haber contestado vuelve a llevar al campo.
            if (missing) mainRef.current?.focus();
          }}
          className={cn(
            "key mb-0 grid h-12 min-w-0 place-items-center rounded-[14px]",
            // Hecha no se hunde: con fondo en la fila quedaría corrida hacia abajo.
            done ? "transform-none! bg-primary/20 text-primary [--key-edge:transparent]" : state === "next" && !missing ? "key-primary" : "key-secondary border-2 border-outline text-fg-muted"
          )}
        >
          <Icon name="check" size={26} />
        </button>
      </div>
      {missing && (
        <p role="alert" className="px-3 pb-2.5 text-right text-ui-sm font-semibold">
          {missing === "reps" ? "¿Cuántas hiciste?" : "¿Cuántos segundos aguantaste?"}
        </p>
      )}
      {set.kind === "drop" && (
        <DropRows
          setLabel={label}
          exerciseName={name}
          measure={measureType === "duration" ? "duration" : "reps"}
          tracksWeight={tracksWeight}
          drops={set.drops}
          previous={previous?.drops}
          onChange={(drops) => onChange({ drops })}
        />
      )}
      {mounted.kind && (
        <SetKindSheet
          open={sheet === "kind"}
          title={`Serie ${label} · ${name}`}
          value={set.kind}
          onPick={(kind) => onChange({ kind })}
          onRemove={onRemove}
          onClose={() => setSheet(null)}
        />
      )}
      {mounted.history && set.routineSetId && (
        <Sheet open={sheet === "history"} onClose={() => setSheet(null)} title={`${name} · Serie ${label}`}>
          {sheet === "history" ? <SetHistoryList routineSetId={set.routineSetId} routineName={routineName} linkWorkouts={false} /> : null}
        </Sheet>
      )}
    </li>
  );
}
