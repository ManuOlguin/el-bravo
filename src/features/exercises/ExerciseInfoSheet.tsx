"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Button, InlineNotice, ProgressBar, Sheet, Skeleton, cn } from "@/src/components/ui";
import { getExerciseDetailAction } from "@/src/server/actions/exercises";
import { ExerciseThumb } from "./ExerciseThumb";
import { Exercise3DButton } from "./three/Exercise3DButton";
import { EQUIPMENT_LABEL, type ExerciseDetail } from "./types";

/** Detalles ya pedidos, por id (en memoria, por pestaña). */
const detailCache = new Map<string, ExerciseDetail>();

function useExerciseDetail(exerciseId: string) {
  const [result, setResult] = useState<{ id: string; detail: ExerciseDetail | null; error: string | null; offline?: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (detailCache.has(exerciseId)) return;
    let cancelled = false;
    getExerciseDetailAction(exerciseId)
      .then((r) => {
        if (cancelled) return;
        if (r.ok) detailCache.set(exerciseId, r.data);
        setResult({ id: exerciseId, detail: r.ok ? r.data : null, error: r.ok ? null : r.error });
      })
      .catch(() => {
        if (!cancelled) setResult({ id: exerciseId, detail: null, error: "No pudimos cargar el ejercicio. Revisá tu conexión.", offline: true });
      });
    return () => {
      cancelled = true;
    };
  }, [exerciseId, attempt]);

  const cached = detailCache.get(exerciseId) ?? null;
  const mine = result?.id === exerciseId ? result : null;
  return {
    detail: cached ?? mine?.detail ?? null,
    error: cached ? null : (mine?.error ?? null),
    /** Solo si falló la red: si contestó el servidor (es un ejercicio propio de otra persona), volver a pedirlo da lo mismo. */
    retry: mine?.offline
      ? () => {
          setResult(null);
          setAttempt((a) => a + 1);
        }
      : null,
  };
}

function Detail({ detail }: { detail: ExerciseDetail }) {
  const hasText = !!detail.description || detail.instructions.length > 0;
  const photo = <ExerciseThumb mediaUrl={detail.mediaUrl} groupKey={detail.primaryGroupKey} size="lg" />;
  return (
    <div className="grid grid-cols-1 gap-3.5">
      {detail.model3d ? <Exercise3DButton model={detail.model3d} name={detail.name} photo={photo} /> : detail.mediaUrl ? photo : null}
      <p className="text-ui-sm">
        <b>{EQUIPMENT_LABEL[detail.equipment]}</b>
        {detail.nameEn ? <span className="text-fg-muted"> · {detail.nameEn}</span> : null}
      </p>
      {hasText ? (
        <>
          {!detail.reviewed ? (
            <p className="rounded-key bg-well px-3.5 py-2.5 text-ui-xs text-fg-muted">Texto en revisión: todavía no lo revisó una persona.</p>
          ) : null}
          {detail.description ? <p className="text-ui-sm">{detail.description}</p> : null}
          {detail.instructions.length > 0 ? (
            <ol className="grid grid-cols-1 gap-2.5">
              {detail.instructions.map((step, i) => {
                const avoid = step.startsWith("Evitá:");
                return (
                  <li key={i} className="flex gap-3">
                    <span
                      aria-hidden="true"
                      className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-full text-ui-xs font-bold", avoid ? "bg-danger text-bg" : "bg-well")}
                    >
                      {avoid ? "!" : i + 1}
                    </span>
                    <span className={cn("min-w-0 flex-1 text-ui-sm", avoid && "text-danger")}>{step}</span>
                  </li>
                );
              })}
            </ol>
          ) : null}
        </>
      ) : (
        <p className="text-ui-sm text-fg-muted">Todavía no tenemos la explicación de este ejercicio.</p>
      )}
      {detail.muscles.length > 0 ? (
        <section aria-label="Músculos que trabaja">
          <h3 className="font-title text-ui-md">Músculos que trabaja</h3>
          <ul className="mt-2 grid grid-cols-1 gap-2">
            {detail.muscles.map((m) => (
              <li key={m.name} className="grid grid-cols-[minmax(0,7.5rem)_minmax(2rem,1fr)_auto] items-center gap-2.5 text-ui-sm">
                <span className="min-w-0 break-words">{m.name}</span>
                <span aria-hidden="true">
                  <ProgressBar value={m.percentage / 100} />
                </span>
                <span className="min-w-12 text-right font-semibold tabular-nums">{m.percentage}%</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

/** El contenido solo, para mostrarlo dentro de una hoja ya abierta. */
export function ExerciseInfoBody({ exerciseId }: { exerciseId: string }) {
  const { detail, error, retry } = useExerciseDetail(exerciseId);
  if (detail) return <Detail detail={detail} />;
  if (error)
    return (
      <InlineNotice
        kind="danger"
        action={
          retry ? (
            <Button variant="secondary" size="sm" onClick={retry}>
              Reintentar
            </Button>
          ) : undefined
        }
      >
        {error}
      </InlineNotice>
    );
  return (
    <div className="space-y-4" aria-busy="true">
      <Skeleton className="h-[200px] w-full" />
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-4 w-2/3" />
      <Skeleton className="h-4 w-1/2" />
      <span className="sr-only">Cargando…</span>
    </div>
  );
}

/** Cómo se hace un ejercicio: foto o 3D, pasos y músculos. */
export function ExerciseInfoSheet({ exerciseId, name, open, onClose }: { exerciseId: string; name?: string; open: boolean; onClose(): void }) {
  return (
    <Sheet open={open} onClose={onClose} title={name ?? "Ejercicio"}>
      {open ? <ExerciseInfoBody exerciseId={exerciseId} /> : null}
    </Sheet>
  );
}

/** El "?" chico que acompaña al nombre. */
export const InfoMark = () => (
  <span aria-hidden="true" className="grid h-[24px] w-[24px] shrink-0 place-items-center rounded-full bg-well font-sans text-[13px] font-bold text-fg-muted">
    ?
  </span>
);

/** El nombre es el botón. Va adentro de un `h3`. Sin `aria-label`: el título tiene que seguir llamándose como el ejercicio. */
export function ExerciseNameButton({ exerciseId, name }: { exerciseId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  return (
    <>
      <button
        type="button"
        title="Cómo se hace"
        aria-haspopup="dialog"
        onClick={() => {
          setMounted(true);
          setOpen(true);
        }}
        className="-my-2 flex min-h-11 max-w-full items-center gap-[8px] py-2 text-left"
      >
        <span className="min-w-0 break-words">{name}</span>
        <InfoMark />
      </button>
      {/* Fuera del título: si no, hereda su letra y suma su texto al nombre del `h3`. Se monta con el primer toque. */}
      {mounted ? createPortal(<ExerciseInfoSheet exerciseId={exerciseId} name={name} open={open} onClose={() => setOpen(false)} />, document.body) : null}
    </>
  );
}
