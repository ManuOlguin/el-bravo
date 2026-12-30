"use client";
import { useEffect, useState } from "react";
import { RoutinePoster, RoutineTile } from "@/src/components/game";
import { Button, EmptyState, InlineNotice, LinkButton, Sheet } from "@/src/components/ui";
import { useDraftOwner } from "@/src/features/workout/draft-owner";
import { posterReason } from "@/src/features/routines/list";
import { BLANK_LIVE_HREF } from "@/src/features/workout/live-draft";
import { plural } from "@/src/lib/plural";
import { loadTrainSheetAction } from "./actions";
import { sheetDetail, sheetShape, type TrainRoutine } from "./order";
import { RegisterQuietLink } from "./RegisterQuietLink";

type Loaded = { routines: TrainRoutine[]; today: string };
/** Lo último que se cargó, y de quién: la hoja abre con eso a la vista y se pone al día sola. */
let cache: { owner: string | null; data: Loaded } | null = null;

const refOf = (r: TrainRoutine) => ({ id: r.id, name: r.name, muscles: r.muscles });
const hrefOf = (r: TrainRoutine) => `/routines/${r.id}`;
const startOf = (r: TrainRoutine) => `/routines/${r.id}/live`;

/** Las rutinas como portadas: una, el afiche bajo; dos, lado a lado; tres o más, se deslizan y asoma la siguiente. */
function Covers({ routines, today }: Loaded) {
  const shape = sheetShape(routines.length);
  if (shape === "empty") {
    return (
      <EmptyState
        tone="green"
        pose="lift"
        title="Todavía no tenés rutinas."
        description="Armá la tuya o arrancá con la de alguien del grupo."
        action={
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(6.5rem,100%),1fr))] gap-2.5">
            <LinkButton href="/routines/new" variant="secondary" fullWidth>
              Crear una
            </LinkButton>
            <LinkButton href="/routines/people" variant="secondary" fullWidth>
              Copiar una
            </LinkButton>
          </div>
        }
      />
    );
  }
  if (shape === "poster") {
    const [r] = routines;
    return <RoutinePoster compact routine={refOf(r)} reason={posterReason(r, null, today)} facts={[plural(r.exerciseCount, "ejercicio", "ejercicios")]} href={hrefOf(r)} startHref={startOf(r)} />;
  }
  const tiles = routines.map((r, i) => (
    <li key={r.id} className={shape === "row" ? "grid w-[min(148px,40vw)] shrink-0 snap-start grid-cols-1" : "grid grid-cols-1"}>
      <RoutineTile routine={refOf(r)} detail={sheetDetail(r, i === 0, today)} href={hrefOf(r)} startHref={startOf(r)} state={r.lastUsedOn === today ? "done-today" : r.lastUsedOn ? "normal" : "never"} />
    </li>
  ));
  return shape === "pair" ? (
    <ul aria-label="Tus rutinas" className="grid grid-cols-2 gap-3">
      {tiles}
    </ul>
  ) : (
    // Se sale del relleno de la hoja para que la última asome contra el borde. El `-mx-5` cancela el relleno lateral de `Sheet`; lo de adentro no crece con la letra, para que la tercera siga asomando.
    <ul aria-label="Tus rutinas" className="-mx-5 flex snap-x scroll-px-[min(1.25rem,20px)] gap-[min(0.75rem,12px)] overflow-x-auto px-[min(1.25rem,20px)] pb-1">
      {tiles}
    </ul>
  );
}

/** La hoja del botón del medio: tus rutinas para empezar, "Entrenamiento en blanco" y "Registrar uno que ya hice". */
export function TrainSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const owner = useDraftOwner();
  const [data, setData] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    /* eslint-disable react-hooks/set-state-in-effect -- al abrir: primero lo que ya se sabía, después lo del servidor */
    setFailed(false);
    setData(cache && cache.owner === owner ? cache.data : null);
    /* eslint-enable react-hooks/set-state-in-effect */
    loadTrainSheetAction()
      .then((r) => {
        if (!alive) return;
        if (!r.ok) return setFailed(true);
        cache = { owner, data: r.data };
        setData(r.data);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [open, owner, attempt]);

  const none = data !== null && data.routines.length === 0;
  return (
    <Sheet open={open} onClose={onClose} title="Entrenar">
      <div className="grid grid-cols-1 gap-3">
        {data ? (
          <Covers {...data} />
        ) : failed ? (
          <InlineNotice
            kind="danger"
            action={
              <Button variant="secondary" size="sm" onClick={() => setAttempt((n) => n + 1)}>
                Reintentar
              </Button>
            }
          >
            No pudimos cargar tus rutinas.
          </InlineNotice>
        ) : (
          <div role="status" aria-label="Cargando tus rutinas" className="h-36 rounded-card bg-well motion-safe:animate-pulse" />
        )}
        {/* Sin rutinas, arrancar en blanco es lo principal. Con una, el principal es su "Empezar". */}
        <LinkButton href={BLANK_LIVE_HREF} variant={none ? "primary" : "secondary"} size="lg" fullWidth icon="plus">
          Entrenamiento en blanco
        </LinkButton>
        <RegisterQuietLink />
      </div>
    </Sheet>
  );
}
