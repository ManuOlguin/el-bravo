import { cn } from "@/src/components/ui";
import { SetHistoryButton } from "@/src/features/workout/SetHistorySheet";
import { rowTone } from "@/src/features/workout/set-row-style";
import { setTable, type TableExercise } from "./set-rows";

/**
 * Serie, kilos, reps, descanso (si varía) e historial. Las filas toman las columnas de la lista, así se alinean solas.
 * Angosta, se achican los números y las columnas; con la letra muy grande, la serie y el botón suben a su propio renglón.
 */
const columns = (rest: boolean, history: boolean) =>
  cn(
    "grid gap-x-[6px]",
    rest && history && "grid-cols-[minmax(0,1fr)_minmax(3.25rem,auto)_minmax(2.25rem,auto)_auto_44px] @max-[18rem]:grid-cols-[minmax(0,1fr)_auto_auto_auto_44px]",
    rest && !history && "grid-cols-[minmax(0,1fr)_minmax(3.25rem,auto)_minmax(2.25rem,auto)_auto]",
    !rest && history && "grid-cols-[minmax(0,1fr)_minmax(4.125rem,auto)_minmax(3.25rem,auto)_44px]",
    !rest && !history && "grid-cols-[minmax(0,1fr)_minmax(4.125rem,auto)_minmax(3.25rem,auto)]",
    "@max-[13rem]:gap-x-[4px] @max-[13rem]:grid-cols-[repeat(var(--values),auto)]"
  );

const LINE = "col-span-full grid grid-cols-subgrid items-center";
const LABEL = "min-w-0 break-words";
const NUMBER = "min-w-0 text-center font-number text-ui-md [overflow-wrap:anywhere] @max-[18rem]:text-[length:min(var(--text-ui-sm),6vw)]";

const isNumber = (text: string) => /^\d+$/.test(text);

/** Un valor de la fila. La columna dice qué es a la vista; al lector se lo dice la palabra. */
function Value({ text, word, missing }: { text: string | null; word: string; missing: string }) {
  return (
    <span className={NUMBER}>
      {text === null ? <span aria-hidden="true">—</span> : text}
      <span className="sr-only">{text === null ? `${missing}, ` : ` ${word}, `}</span>
    </span>
  );
}

/** Las series de un ejercicio de la rutina, para leer: una fila por serie. */
export function RoutineSetRows({ exercise: e, canSeeHistory }: { exercise: TableExercise & { exercise: { name: string } }; canSeeHistory: boolean }) {
  const { amountLabel, hasRest, rows } = setTable(e);
  const history = canSeeHistory && rows.some((r) => r.id);
  const { name } = e.exercise;
  const pad = cn("pl-[10px]", history ? "@max-[13rem]:pr-[10px]" : "pr-[10px]");
  const values = (s: { kilos: string | null; amount: string | null }) => (
    <>
      <Value text={s.kilos} word="kilos" missing="Sin kilos" />
      <Value text={s.amount} word={amountLabel === "Reps" && isNumber(s.amount ?? "") ? "repeticiones" : ""} missing={amountLabel === "Reps" ? "Sin repeticiones" : "Sin tiempo"} />
    </>
  );

  return (
    // En px: con la letra grande crece el texto, no el aire. Las franjas van de borde a borde del contenido de la tarjeta, alineadas con el título.
    <div className="@container mt-2">
      <div className={columns(hasRest, history)} style={{ "--values": hasRest ? 3 : 2 } as React.CSSProperties}>
        <div aria-hidden="true" className={cn(LINE, pad, "mb-1 text-center text-[length:min(var(--text-ui-xs),14px)] leading-tight text-on-tone")}>
          <span className="text-left @max-[13rem]:hidden">Serie</span>
          <span>Kilos</span>
          <span>{amountLabel}</span>
          {hasRest ? <span>Descanso</span> : null}
        </div>
        <ul className="col-span-full grid grid-cols-subgrid gap-y-1" aria-label={`Series de ${name}`}>
          {rows.map((r, i) => (
            <li key={r.id ?? i} className={cn("col-span-full grid grid-cols-subgrid rounded-[14px] @max-[13rem]:pb-[8px]", pad, rowTone(r.kind, r.alt))}>
              <div className={cn(LINE, "min-h-[44px]")}>
                <span className={cn(LABEL, "font-number text-ui-sm", history ? "@max-[13rem]:order-first @max-[13rem]:col-start-1 @max-[13rem]:col-end-[-2]" : "@max-[13rem]:col-span-full")}>
                  <span aria-hidden="true">{r.label}</span>
                  <span className="sr-only">{r.name}, </span>
                </span>
                {values(r)}
                {r.rest ? (
                  <span className={NUMBER}>
                    <span className="sr-only">descanso </span>
                    {r.rest}
                  </span>
                ) : null}
                {history && r.id ? (
                  <span className="@max-[13rem]:order-first @max-[13rem]:-mr-[10px] @max-[13rem]:justify-self-end">
                    <SetHistoryButton routineSetId={r.id} name={r.name} spoken={r.spoken} exerciseName={name} />
                  </span>
                ) : null}
              </div>
              {r.drops.map((d, j) => (
                <div key={j} className={cn(LINE, "min-h-[36px]")}>
                  <span className={cn(LABEL, "text-ui-xs text-on-tone @max-[13rem]:col-span-full")}>Bajada {j + 1}</span>
                  {values(d)}
                </div>
              ))}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
