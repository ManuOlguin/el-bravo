import { Fragment } from "react";
import Link from "next/link";
import { Card, Icon } from "@/src/components/ui";
import { RoutineCover } from "@/src/components/game";
import { ExerciseNameButton } from "@/src/features/exercises";
import { KIND_LABEL, setFullText, setLabels } from "../format";
import type { WorkoutDetail } from "../server/queries";
import { SupersetTag } from "../SupersetTag";
import { SaveAsRoutine } from "./SaveAsRoutine";

/** Lo que se hizo, serie por serie. La rutina se abre solo si es propia; las notas también son solo para quien las escribió. */
export function WorkoutExercises({
  exercises,
  routine,
  own,
  saveAs,
}: {
  exercises: WorkoutDetail["exercises"];
  routine: WorkoutDetail["routine"];
  own: boolean;
  /** Se puede guardar como rutina, con este nombre propuesto. */
  saveAs: { activityId: string; defaultName: string } | null;
}) {
  if (exercises.length === 0) return null;
  const cover = routine && (
    <>
      <RoutineCover routine={routine} />
      <span className="min-w-0 flex-1">
        <span className="block text-ui-sm text-on-tone">Rutina</span>
        <span className="block font-title text-ui-md break-words">{routine.name}</span>
      </span>
    </>
  );
  return (
    <section aria-label="Ejercicios">
      <Card tone="green" title={routine ? undefined : "Ejercicios"}>
        {/* A la vista ya lo dice la fila de la rutina. */}
        {routine && <h2 className="sr-only">Series de {routine.name}</h2>}
        {routine &&
          (own ? (
            <Link href={`/routines/${routine.id}`} className="flex min-h-14 items-center gap-3">
              {cover}
              <Icon name="chevron-right" size={20} className="shrink-0" />
            </Link>
          ) : (
            <div className="flex min-h-14 items-center gap-3">{cover}</div>
          ))}
        {exercises.map((e, i) => {
          const labels = setLabels(e.sets);
          return (
            <Fragment key={e.id}>
              <section className="mt-3">
                <h3 className="py-2 text-ui-sm font-bold break-words">
                  <ExerciseNameButton exerciseId={e.exercise.id} name={e.exercise.name} />
                </h3>
                {own && e.notes && <p className="mb-2 text-ui-sm break-words text-on-tone">«{e.notes}»</p>}
                <ol className="flex flex-wrap gap-1.5">
                  {e.sets.map((s, i) => (
                    <li key={s.id} className="flex min-h-9 max-w-full flex-wrap items-center gap-x-2 rounded-[14px] bg-well py-1 pr-3 pl-2.5">
                      <span className="text-ui-xs font-bold text-fg-muted">{s.kind === "normal" ? labels[i] : KIND_LABEL[s.kind]}</span>
                      <span className="min-w-0 font-number text-ui-sm">
                        {/* Un dropset corta de renglón entre bajadas, nunca entre los kilos y "kg". */}
                        {setFullText(s)
                          .split(" → ")
                          .map((step, n) => (
                            <Fragment key={n}>
                              {n > 0 && " → "}
                              <span className="whitespace-nowrap">{step}</span>
                
            </Fragment>
                        ))}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
            {e.supersetGroup !== null && e.supersetGroup === exercises[i + 1]?.supersetGroup ? <SupersetTag inline /> : null}
            </Fragment>
          );
        })}
        {saveAs && <SaveAsRoutine {...saveAs} className="mt-4" />}
      </Card>
    </section>
  );
}
