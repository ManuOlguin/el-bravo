"use client";
import { useEffect, useState } from "react";
import { Button, Field, Icon, NumberInput, Sheet, cn } from "@/src/components/ui";
import { formatDuration, localTimeOf } from "@/src/lib/time";
import { OTHER_CATEGORY_SLUG } from "@/src/server/activities/category-label";
import { CategoryPicker } from "../CategoryPicker";
import { finishTitle, keptText } from "../live-copy";
import { durationFor, maxMinutes, minutesUntil, type EndChoice, type LiveStatus } from "../live-session";
import type { CategoryOption } from "../types";

const setsText = (n: number) => (n === 1 ? "1 serie" : `${n} series`);

/** "¿Cuándo terminaste?": para un entrenamiento que quedó abierto o es muy largo. */
function EndPicker({ status, value, onChange, tz }: { status: LiveStatus; value: EndChoice; onChange(v: EndChoice): void; tz: string }) {
  const now = status.nowMs;
  const at = (ms: number) => `A las ${localTimeOf(new Date(ms), tz)} · ${formatDuration(minutesUntil(status, ms))}`;
  const options: { choice: EndChoice; title: string; detail: string }[] = [
    ...(status.lastSetAtMs !== null && status.suggestedEndMs < now
      ? [{ choice: { kind: "suggested" } as const, title: "Después de mi última serie", detail: at(status.suggestedEndMs) }]
      : []),
    { choice: { kind: "now" }, title: "Recién", detail: at(now) },
    { choice: { kind: "custom", minutes: value.kind === "custom" ? value.minutes : 60 }, title: "Otra duración", detail: "La cargo yo" },
  ];
  return (
    <div className="mt-1.5">
      <p className="text-ui-sm font-bold">¿Cuándo terminaste?</p>
      <div role="radiogroup" aria-label="¿Cuándo terminaste?" className="mt-2 grid gap-1.5">
        {options.map((o) => {
          const selected = value.kind === o.choice.kind;
          return (
            <button
              key={o.choice.kind}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(o.choice)}
              className={cn("flex min-h-14 items-center gap-3 rounded-2xl border-3 bg-well px-3 py-1 text-left", selected ? "border-primary" : "border-transparent")}
            >
              <span className="min-w-0 flex-1">
                <b className="block text-ui-sm">{o.title}</b>
                <span className="block text-ui-xs text-fg-muted">{o.detail}</span>
              </span>
              {selected && <Icon name="check" size={20} className="shrink-0 text-primary" />}
            </button>
          );
        })}
      </div>
      {value.kind === "custom" && (
        <Field label="Minutos" htmlFor="live-minutes" className="mt-3">
          <NumberInput value={value.minutes} min={1} max={maxMinutes(status)} suffix="min" onChange={(v) => onChange({ kind: "custom", minutes: v ?? 1 })} />
        </Field>
      )}
    </div>
  );
}

type BodyProps = {
  name: string | null;
  done: number;
  total: number;
  /** La actividad elegida; con "Otra", lo que se escribió. */
  activity: string | undefined;
  minutes: number;
  /** Lo que quedó afuera por la pausa; 0 si no hubo, o si la duración se cargó a mano. */
  pausedMinutes: number;
  onMinutes(m: number): void;
  end: { status: LiveStatus; value: EndChoice; onChange(v: EndChoice): void } | null;
  tz: string;
  onSave(): void;
  onDiscard(): void;
  onClose(): void;
  onPickCategory(): void;
};

function Body({ name, done, total, activity, minutes, pausedMinutes, onMinutes, end, tz, onSave, onDiscard, onClose, onPickCategory }: BodyProps) {
  const [editing, setEditing] = useState(false);
  // Aparece debajo del dedo: el segundo toque de un doble toque en "Terminar" no tiene que caer en "Descartar".
  const [settling, setSettling] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setSettling(false), 650);
    return () => clearTimeout(t);
  }, []);
  const duration = formatDuration(minutes);
  return (
    <div className={cn(settling && "pointer-events-none")}>
      <div className="flex flex-wrap items-center gap-x-1 text-ui-sm font-semibold">
        <span>
          {done} de {setsText(total)} ·
        </span>
        {end || done === 0 ? (
          <span className="min-h-11 content-center">{duration}</span>
        ) : (
          <button
            type="button"
            aria-expanded={editing}
            onClick={() => setEditing((v) => !v)}
            className="min-h-11 min-w-11 px-1 underline decoration-dotted underline-offset-4"
          >
            {duration}
          </button>
        )}
        {editing && !end && (
          <span className="ml-auto flex gap-2">
            <Button variant="secondary" size="sm" aria-label="Un minuto menos" onClick={() => onMinutes(Math.max(1, minutes - 1))}>
              −1
            </Button>
            <Button variant="secondary" size="sm" aria-label="Un minuto más" onClick={() => onMinutes(minutes + 1)}>
              +1
            </Button>
          </span>
        )}
      </div>
      {pausedMinutes > 0 ? (
        <p className="mb-1.5 flex items-center gap-2 text-ui-sm text-fg-muted">
          <Icon name="pause" size={14} className="shrink-0" />
          Sin contar {formatDuration(pausedMinutes)} en pausa.
        </p>
      ) : null}
      {done > 0 && (
        <>
          {end ? <EndPicker {...end} tz={tz} /> : <p className="text-ui-sm text-fg-muted">{keptText(name, done, total)}</p>}
          <button
            type="button"
            aria-label={`Actividad: ${activity ?? "sin elegir"}. Cambiar`}
            aria-haspopup="dialog"
            onClick={onPickCategory}
            className="mt-2.5 flex min-h-12 w-full flex-wrap items-center justify-between gap-x-3 rounded-2xl bg-well px-3.5 text-left text-ui-sm"
          >
            <b className="min-w-0 [overflow-wrap:anywhere]">{activity ?? "Elegí qué hiciste"}</b>
            <span className="font-semibold text-primary">Cambiar</span>
          </button>
          <Button size="lg" fullWidth className="mt-5" onClick={onSave}>
            Guardar {setsText(done)}
          </Button>
        </>
      )}
      <Button variant="secondary" fullWidth className="mt-3" onClick={onClose}>
        Seguir entrenando
      </Button>
      <Button variant="plain" fullWidth className="mt-3 text-danger" onClick={onDiscard}>
        Descartar entrenamiento
      </Button>
    </div>
  );
}

/** Terminar el entrenamiento: qué se guarda, cuánto duró, qué actividad es y, al final, descartarlo. */
export function FinishSheet({
  open,
  onClose,
  name,
  done,
  total,
  categories,
  categoryId,
  onCategory,
  customName,
  onCustomName,
  minutes,
  pausedMinutes,
  onMinutes,
  end,
  tz,
  onSave,
  onDiscard,
}: {
  open: boolean;
  onClose(): void;
  name: string | null;
  done: number;
  total: number;
  categories: CategoryOption[];
  categoryId: string | null;
  onCategory(id: string): void;
  customName: string;
  onCustomName(v: string): void;
  minutes: number;
  /** Lo que quedó afuera por la pausa; 0 si no hubo, o si la duración se cargó a mano. */
  pausedMinutes: number;
  onMinutes(m: number): void;
  /** Con hora de fin para elegir (entrenamiento olvidado o muy largo). */
  end: { status: LiveStatus; value: EndChoice; onChange(v: EndChoice): void } | null;
  tz: string;
  onSave(): void;
  onDiscard(): void;
}) {
  const [picking, setPicking] = useState(false);
  const [nameError, setNameError] = useState<string>();
  const category = categories.find((c) => c.id === categoryId);
  const missingName = category?.slug === OTHER_CATEGORY_SLUG && !customName.trim();
  /** Con "Otra" sin nombre no se sigue: se muestra dónde falta. */
  const withName = (go: () => void) => {
    if (!missingName) return go();
    setNameError("Escribí qué hiciste.");
    setPicking(true);
    setTimeout(() => document.getElementById("custom-category")?.focus(), 60);
  };
  // Al pasar a elegir la actividad, el `close` de esta hoja llega tarde: no es que la persona se haya ido.
  const closeMain = () => {
    if (!picking) onClose();
  };
  const shown = end ? durationFor(end.value, end.status) : minutes;
  return (
    <>
      <Sheet open={open && !picking} onClose={closeMain} title={finishTitle(name, done)}>
        {open && !picking ? (
          <Body
            name={name}
            done={done}
            total={total}
            activity={category?.slug === OTHER_CATEGORY_SLUG ? customName.trim() || category.name : category?.name}
            minutes={shown}
            pausedMinutes={pausedMinutes}
            onMinutes={onMinutes}
            end={end}
            tz={tz}
            onSave={() => withName(onSave)}
            onDiscard={onDiscard}
            onClose={onClose}
            onPickCategory={() => setPicking(true)}
          />
        ) : null}
      </Sheet>
      <Sheet open={open && picking} onClose={() => setPicking(false)} title="¿Qué hiciste?">
        {open && picking ? (
          <>
            <CategoryPicker
              categories={categories}
              value={categoryId}
              onChange={(id) => {
                onCategory(id);
                setNameError(undefined);
                // "Otra" sigue abierta: falta escribir qué fue.
                if (categories.find((c) => c.id === id)?.slug !== OTHER_CATEGORY_SLUG) setPicking(false);
              }}
              customName={customName}
              onCustomNameChange={(v) => {
                onCustomName(v);
                setNameError(undefined);
              }}
              customNameError={nameError}
            />
            {category?.slug === OTHER_CATEGORY_SLUG ? (
              <Button size="lg" fullWidth className="mt-5" onClick={() => withName(() => setPicking(false))}>
                Listo
              </Button>
            ) : null}
          </>
        ) : null}
      </Sheet>
    </>
  );
}
