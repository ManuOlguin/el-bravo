"use client";
import { useState } from "react";
import { Icon, Sheet, SheetOption, cn } from "@/src/components/ui";
import { restOptions } from "@/src/features/routines/editor";
import type { ExerciseDraft, WorkoutAction } from "./state";
import { cardSuperset, joinedToNext } from "./superset";
import { SupersetHooks, linkRow, tagClass } from "./SupersetTag";

const pillClass = "flex min-h-8 items-center gap-1.5 rounded-full bg-surface-3 px-3 py-1 text-ui-xs font-bold ring-4 ring-bg";

/** Lo que va entre dos ejercicios: "Unir" y, unidos, el enganche. Tocarlo abre el descanso de la superserie y "Separar". */
export function SupersetLink({
  exercises,
  index,
  canJoin = false,
  folded,
  dispatch,
  undoable,
}: {
  exercises: ExerciseDraft[];
  /** El de arriba. */
  index: number;
  /** Muestra "Unir" entre los sueltos. */
  canJoin?: boolean;
  /** Las dos tarjetas están plegadas. */
  folded?: boolean;
  dispatch: React.Dispatch<WorkoutAction>;
  /** Ejecuta el cambio y muestra un toast con "Deshacer". */
  undoable(action: WorkoutAction, message: string): void;
}) {
  const [view, setView] = useState<"menu" | "rest" | null>(null);
  const [above, below] = [exercises[index], exercises[index + 1]];
  const joined = joinedToNext(exercises, index);
  if (!below || (!joined && !canJoin)) return null;
  const superset = joined ? cardSuperset(exercises, index) : null;
  const names = `${above.exercise.name} y ${below.exercise.name}`;
  const close = () => setView(null);

  return (
    <>
      <div data-superset-link className={cn(linkRow, joined ? "-my-6" : "-my-[26px]")}>
        {joined ? <SupersetHooks short={folded} /> : null}
        {/* El mismo botón en los dos estados: al unir o separar no se pierde el foco. */}
        <button
          type="button"
          aria-label={joined ? `Superserie de ${names}` : `Unir ${names}`}
          aria-haspopup={joined ? "dialog" : undefined}
          onClick={() => (joined ? setView("menu") : undoable({ type: "joinNext", key: above.key }, `Uniste ${names}.`))}
          className="pointer-events-auto grid min-h-11 place-items-center"
        >
          <span className={joined ? tagClass : pillClass}>
            <Icon name="link" size={16} className="shrink-0" />
            {joined ? "Superserie" : "Unir"}
          </span>
        </button>
      </div>
      {/* Afuera de la fila, que no recibe toques. */}
      <Sheet open={view !== null && superset !== null} onClose={close} title="Superserie">
        {superset && view === "menu" ? (
          <div className="-mx-3">
            <SheetOption detail={superset.text} onClick={() => setView("rest")}>
              Descanso
            </SheetOption>
            <SheetOption
              onClick={() => {
                close();
                undoable({ type: "splitAfter", key: above.key }, `Separaste ${names}.`);
              }}
            >
              Separar
            </SheetOption>
          </div>
        ) : superset && view === "rest" ? (
          <div className="-mx-3">
            {restOptions(superset.restSeconds).map((o) => (
              <SheetOption
                key={o.seconds}
                selected={superset.restSeconds === o.seconds}
                onClick={() => {
                  dispatch({ type: "setSupersetRest", key: above.key, seconds: o.seconds });
                  close();
                }}
              >
                {o.label}
              </SheetOption>
            ))}
          </div>
        ) : null}
      </Sheet>
    </>
  );
}
