"use client";
import { useRef, useState } from "react";
import { NumberInput, cn } from "@/src/components/ui";
import { MAX_DROPS, type DropStep } from "@/src/lib/sets";
import { KIND_LABEL, formatKg, setText, type PreviousSetLike } from "./format";
import { CheckIcon, HistoryIcon, TrashIcon } from "./icons";
import { SetHistoryButton } from "./SetHistorySheet";
import { blankDrop, type SetDraft, type WorkoutMode } from "./state";

/** Plantilla de columnas compartida por el encabezado (`SetTable`) y las filas. */
export function setGridClass(mode: WorkoutMode) {
  if (mode === "plan") return "grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1fr)] sm:grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1fr)_2.25rem]";
  if (mode === "live")
    return "grid-cols-[2.5rem_minmax(0,1fr)_4rem_4rem_2.75rem] sm:grid-cols-[2.5rem_minmax(0,1fr)_4.5rem_4.5rem_2.75rem_2.25rem]";
  return "grid-cols-[2.5rem_minmax(0,1fr)_4rem_4rem] sm:grid-cols-[2.5rem_minmax(0,1fr)_4.5rem_4.5rem_2.25rem]";
}

const REVEAL = 88; // px que se corre la fila para mostrar "Eliminar"

const compactInput = "[&_input]:h-10 [&_input]:px-1 [&_input]:text-center [&_input]:font-semibold";

export function SetRow({
  label,
  exerciseName,
  set,
  mode,
  measure,
  tracksWeight,
  previous,
  onChange,
  onToggleDone,
  onRemove,
  onCycleKind,
}: {
  label: string;
  exerciseName: string;
  set: SetDraft;
  mode: WorkoutMode;
  measure: "reps" | "duration";
  tracksWeight: boolean;
  previous?: PreviousSetLike;
  onChange(patch: Partial<Omit<SetDraft, "key">>): void;
  onToggleDone(): void;
  onRemove(): void;
  onCycleKind(): void;
}) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; base: number; locked: "h" | "v" | null } | null>(null);
  const done = mode === "live" && set.completed;
  const valueKey = measure === "duration" ? "durationSeconds" : "reps";
  const value = set[valueKey];
  // En un dropset, las bajadas de la última vez se ven en sus propias filas.
  const previousText = previous ? setText(set.kind === "drop" ? { ...previous, drops: [] } : previous) : "—";
  const prevValue = previous ? previous[valueKey] : null;

  // Swipe a la izquierda revela "Eliminar" (solo touch; en desktop hay un botón al hover).
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    drag.current = { x: t.clientX, y: t.clientY, base: dx, locked: null };
  };
  const onTouchMove = (e: React.TouchEvent) => {
    const d = drag.current;
    if (!d) return;
    const t = e.touches[0];
    const mx = t.clientX - d.x;
    const my = t.clientY - d.y;
    if (!d.locked) {
      if (Math.abs(mx) < 8 && Math.abs(my) < 8) return;
      d.locked = Math.abs(mx) > Math.abs(my) ? "h" : "v";
      if (d.locked === "h") setDragging(true);
    }
    if (d.locked === "h") setDx(Math.max(-REVEAL - 24, Math.min(0, d.base + mx)));
  };
  const onTouchEnd = () => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (d?.locked === "h") setDx((x) => (x < -REVEAL / 2 ? -REVEAL : 0));
  };

  return (
    <div className="relative overflow-hidden rounded-xl">
      {/* Acción revelada por el swipe (solo existe mientras la fila está corrida: las filas tachadas son translúcidas) */}
      {dx < 0 && (
        <button
          type="button"
          onClick={() => {
            setDx(0);
            onRemove();
          }}
          className="absolute inset-y-0 right-0 flex items-center justify-center gap-1 bg-danger text-sm font-bold text-fg active:brightness-90"
          style={{ width: REVEAL }}
        >
          <TrashIcon size={16} />
          Eliminar
        </button>
      )}

      <div
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onClickCapture={(e) => {
          if (dx !== 0) {
            e.stopPropagation();
            e.preventDefault();
            setDx(0);
          }
        }}
        style={{ transform: dx ? `translateX(${dx}px)` : undefined, touchAction: "pan-y" }}
        className={cn(
          "group relative grid items-center gap-1.5 bg-surface-1 px-1 py-1 transition-[transform,background-color] duration-150",
          dragging && "transition-none",
          setGridClass(mode),
          done && "bg-primary/10"
        )}
      >
        <button
          type="button"
          onClick={onCycleKind}
          title={`${KIND_LABEL[set.kind]} (tocá para cambiar)`}
          aria-label={`Serie ${label}, ${KIND_LABEL[set.kind]}. Cambiar tipo`}
          className={cn(
            "grid h-10 w-10 place-items-center rounded-lg text-sm font-bold tabular-nums transition-transform active:scale-90",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
            set.kind === "normal" && "bg-surface-2 text-fg",
            set.kind === "warmup" && "bg-warning/15 text-warning",
            set.kind === "approach" && "bg-surface-3 text-warning",
            set.kind === "drop" && "bg-primary/15 text-primary",
            set.kind === "failure" && "bg-danger/15 text-danger"
          )}
        >
          {label}
        </button>

        {mode === "plan" ? null : set.routineSetId ? (
          <SetHistoryButton
            routineSetId={set.routineSetId}
            label={label}
            exerciseName={exerciseName}
            linkWorkouts={false}
            className="-mx-1 flex h-10 min-w-0 items-center justify-center gap-0.5 rounded-lg text-xs tabular-nums text-fg-subtle hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className={cn("truncate", done && "line-through")}>{previousText}</span>
            <HistoryIcon size={13} className="shrink-0 text-primary" />
          </SetHistoryButton>
        ) : (
          <span className={cn("truncate text-center text-xs tabular-nums text-fg-subtle", done && "line-through")}>{previousText}</span>
        )}

        <div className={cn(done && "opacity-70 [&_input]:line-through")}>
          {tracksWeight ? (
            <NumberInput
              value={set.weightKg}
              onChange={(v) => onChange({ weightKg: v })}
              min={0}
              max={1000}
              aria-label={`Kilos de la serie ${label}`}
              placeholder={previous?.weightKg != null ? formatKg(previous.weightKg) : "kg"}
              className={compactInput}
            />
          ) : (
            <span className="grid h-10 place-items-center text-sm text-fg-subtle" aria-hidden="true">
              —
            </span>
          )}
        </div>

        <div className={cn(done && "opacity-70 [&_input]:line-through")}>
          <NumberInput
            value={value}
            onChange={(v) => onChange({ [valueKey]: v === null ? null : Math.round(v) })}
            min={1}
            max={measure === "duration" ? 36000 : 1000}
            step={1}
            aria-label={measure === "duration" ? `Segundos de la serie ${label}` : `Repeticiones de la serie ${label}`}
            placeholder={prevValue != null ? String(prevValue) : measure === "duration" ? "s" : "reps"}
            className={compactInput}
          />
        </div>

        {mode === "live" && (
          <button
            type="button"
            onClick={onToggleDone}
            aria-pressed={set.completed}
            aria-label={set.completed ? `Desmarcar serie ${label}` : `Marcar serie ${label} como hecha`}
            className={cn(
              "grid h-11 w-11 place-items-center rounded-lg transition-[transform,background-color] duration-100 active:scale-90",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
              set.completed ? "bg-primary-gradient text-on-primary" : "bg-surface-3 text-fg-muted hover:bg-border"
            )}
          >
            <CheckIcon size={20} />
          </button>
        )}

        <button
          type="button"
          onClick={onRemove}
          aria-label={`Eliminar serie ${label}`}
          className="hidden h-9 w-9 place-items-center rounded-lg text-fg-subtle opacity-0 transition-opacity hover:bg-danger/15 hover:text-danger focus-visible:opacity-100 group-hover:opacity-100 sm:grid"
        >
          <TrashIcon size={16} />
        </button>
      </div>

      {set.kind === "drop" && (
        <DropRows label={label} set={set} mode={mode} measure={measure} tracksWeight={tracksWeight} previous={previous?.drops} onChange={(drops) => onChange({ drops })} />
      )}
    </div>
  );
}

/** Bajadas de un dropset: una fila de peso y reps por cada una, alineadas con las columnas de la serie. */
function DropRows({
  label,
  set,
  mode,
  measure,
  tracksWeight,
  previous,
  onChange,
}: {
  label: string;
  set: SetDraft;
  mode: WorkoutMode;
  measure: "reps" | "duration";
  tracksWeight: boolean;
  previous?: DropStep[];
  onChange(drops: DropStep[]): void;
}) {
  const valueKey = measure === "duration" ? "durationSeconds" : "reps";
  const done = mode === "live" && set.completed;
  return (
    <div className={cn("space-y-1 bg-surface-1 pb-1", done && "bg-primary/10")}>
      {set.drops.map((d, i) => {
        const prev = previous?.[i];
        const change = (patch: Partial<DropStep>) => onChange(set.drops.map((x, j) => (j === i ? { ...x, ...patch } : x)));
        return (
          <div key={i} className={cn("grid items-center gap-1.5 px-1", setGridClass(mode), done && "opacity-70 [&_input]:line-through")}>
            <span className="text-center text-sm font-bold text-primary" aria-hidden="true">
              ↳
            </span>
            {mode !== "plan" && <span className="truncate text-center text-xs tabular-nums text-fg-subtle">{prev ? setText(prev) : "—"}</span>}
            {tracksWeight ? (
              <NumberInput
                value={d.weightKg}
                onChange={(v) => change({ weightKg: v })}
                min={0}
                max={1000}
                aria-label={`Kilos de la bajada ${i + 1} de la serie ${label}`}
                placeholder={prev?.weightKg != null ? formatKg(prev.weightKg) : "kg"}
                className={compactInput}
              />
            ) : (
              <span className="grid h-10 place-items-center text-sm text-fg-subtle" aria-hidden="true">
                —
              </span>
            )}
            <NumberInput
              value={d[valueKey]}
              onChange={(v) => change({ [valueKey]: v === null ? null : Math.round(v) })}
              min={1}
              max={measure === "duration" ? 36000 : 1000}
              step={1}
              aria-label={`${measure === "duration" ? "Segundos" : "Repeticiones"} de la bajada ${i + 1} de la serie ${label}`}
              placeholder={prev?.[valueKey] != null ? String(prev[valueKey]) : measure === "duration" ? "s" : "reps"}
              className={compactInput}
            />
          </div>
        );
      })}
      <div className="flex gap-1 pl-12">
        <button
          type="button"
          disabled={set.drops.length >= MAX_DROPS}
          onClick={() => onChange([...set.drops, blankDrop()])}
          aria-label={`Agregar bajada a la serie ${label}`}
          className="h-10 rounded-lg px-3 text-xs font-semibold text-primary hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
        >
          + Bajada
        </button>
        {set.drops.length > 0 && (
          <button
            type="button"
            onClick={() => onChange(set.drops.slice(0, -1))}
            aria-label={`Quitar última bajada de la serie ${label}`}
            className="h-10 rounded-lg px-3 text-xs font-semibold text-fg-muted hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            − Quitar
          </button>
        )}
      </div>
    </div>
  );
}
