"use client";
import { useState } from "react";
import { RoutinePoster, RoutineTile } from "@/src/components/game";
import { EmptyState, IconButton, LinkButton, PageHeader } from "@/src/components/ui";
import { plural } from "@/src/lib/plural";
import { formatDuration } from "@/src/lib/time";
import { agoLabel, capitalize, orderRoutines, posterReason, type RoutineCardView } from "./list";
import { useLiveRoutine } from "./live-now";
import { RoutineMenu } from "./RoutineMenu";
import { RoutineShareSheet } from "./RoutineShareSheet";
import { StartGuard } from "./StartGuard";

const posterFacts = (r: RoutineCardView): string[] => {
  const second = [r.usualMinutes ? formatDuration(r.usualMinutes) : null, r.visibility === "public" ? "pública" : null].filter((x) => x !== null).join(", ");
  return [plural(r.exerciseCount, "ejercicio", "ejercicios"), ...(second ? [capitalize(second)] : [])];
};

const tileState = (r: RoutineCardView, today: string) => (r.lastUsedOn === today ? "done-today" : r.lastUsedOn ? "normal" : "never");

/** Tus rutinas: la que toca en grande y el resto de a dos. */
export function RoutinesScreen({ routines, today }: { routines: RoutineCardView[]; today: string }) {
  const live = useLiveRoutine();
  const [current, setCurrent] = useState<RoutineCardView | null>(null);
  const [sheet, setSheet] = useState<"menu" | "share" | null>(null);
  // El menú muestra lo último que mandó el servidor; si la acabás de borrar, lo que tenía.
  const chosen = routines.find((r) => r.id === current?.id) ?? current;

  const [first, ...rest] = orderRoutines(routines, live?.routineId ?? null, today);
  const refOf = (r: RoutineCardView) => ({ id: r.id, name: r.name, muscles: r.muscles });
  const menuOf = (r: RoutineCardView) => (
    <IconButton
      icon="more"
      label={`Opciones de ${r.name}`}
      aria-haspopup="dialog"
      onClick={() => {
        setCurrent(r);
        setSheet("menu");
      }}
    />
  );

  return (
    <>
      <PageHeader
        title="Rutinas"
        parent="/home"
        action={
          <LinkButton size="sm" variant="secondary" icon="plus" href="/routines/new">
            Nueva
          </LinkButton>
        }
      />
      <StartGuard live={live}>
        {first ? (
          <>
            <h2 className="sr-only">Las que guardaste</h2>
            <ul className="grid grid-cols-1">
              <li data-routine-name={first.name}>
                <RoutinePoster
                  routine={refOf(first)}
                  reason={posterReason(first, first.id === live?.routineId ? live : null, today)}
                  facts={posterFacts(first)}
                  href={`/routines/${first.id}`}
                  startHref={`/routines/${first.id}/live`}
                  menu={menuOf(first)}
                />
              </li>
            </ul>
            {rest.length > 0 ? (
              <ul className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.5rem),1fr))] gap-3">
                {rest.map((r) => (
                  <li key={r.id} data-routine-name={r.name} className="grid grid-cols-1">
                    <RoutineTile
                      routine={refOf(r)}
                      detail={`${capitalize(agoLabel(r.lastUsedOn, today))}${r.visibility === "public" ? ", pública" : ""}`}
                      state={tileState(r, today)}
                      href={`/routines/${r.id}`}
                      startHref={`/routines/${r.id}/live`}
                      menu={menuOf(r)}
                    />
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : (
          <EmptyState
            tone="green"
            pose="lift"
            as="h2"
            title="Todavía no tenés rutinas"
            description="Armá una nueva o importá la que ya tengas."
            action={
              <LinkButton fullWidth href="/routines/new">
                Crear una
              </LinkButton>
            }
          />
        )}
      </StartGuard>
      <LinkButton variant="secondary" fullWidth href="/routines/people" className="mt-3">
        Copiar la de un amigo
      </LinkButton>
      <LinkButton variant="secondary" fullWidth href="/routines/import" className="mt-3">
        Importar una rutina
      </LinkButton>
      {chosen ? (
        <>
          <RoutineMenu
            routine={chosen}
            open={sheet === "menu"}
            onClose={() => setSheet((s) => (s === "menu" ? null : s))}
            onShare={() => setSheet("share")}
            onDeleted={() => setSheet(null)}
          />
          <RoutineShareSheet
            routineId={chosen.id}
            name={chosen.name}
            visibility={chosen.visibility}
            shareUrl={chosen.shareUrl}
            isOwner
            open={sheet === "share"}
            onClose={() => setSheet((s) => (s === "share" ? null : s))}
          />
        </>
      ) : null}
    </>
  );
}
