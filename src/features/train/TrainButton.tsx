"use client";
import Link from "next/link";
import { cn } from "@/src/components/ui/cn";
import { Icon } from "@/src/components/ui/Icon";
import { centerText } from "@/src/features/workout/live-view";
import { useLiveView } from "@/src/features/workout/useLiveView";

const edge =
  "shadow-[0_5px_0_var(--key-edge)] transition-[transform,box-shadow] duration-100 group-active:translate-y-1 group-active:shadow-[0_1px_0_var(--key-edge)]";
/** Con algo en la pila de abajo (`flat`) la tecla deja de sobresalir. */
const lift = (flat: boolean) => (flat ? "mb-[5px] h-[34px] rounded-[14px]" : "-mt-[26px] mb-[5px] h-[50px] rounded-[18px]");

const TONE = {
  work: "key-primary",
  rest: "bg-green-deep text-primary [--key-edge:var(--color-green-deeper)]",
  paused: "key-secondary",
  stale: "key-secondary text-fg-muted opacity-70",
} as const;

/**
 * El botón del medio. Sin entrenamiento en curso abre la hoja "Entrenar". Con uno, lleva a ese entrenamiento y muestra su
 * tiempo: lo entrenado, la cuenta regresiva del descanso, o el reloj quieto si está en pausa.
 */
export function TrainButton({ flat, className, onOpen }: { flat: boolean; /** Las clases de un ítem de la barra. */ className: string; onOpen(): void }) {
  const view = useLiveView();

  if (!view) {
    return (
      <button type="button" aria-haspopup="dialog" onClick={onOpen} className={className}>
        <span className={cn("grid place-items-center key-primary", edge, lift(flat), flat ? "w-13" : "w-[58px]")}>
          <Icon name="play" size={flat ? 22 : 28} />
        </span>
        <span className="whitespace-nowrap">Entrenar</span>
      </button>
    );
  }

  const c = centerText(view);
  return (
    <Link href={view.href} aria-label={c.name} data-live-state={view.state} className={className}>
      <span className={cn("relative flex min-w-[min(4rem,100%)] items-center justify-center gap-1 overflow-hidden px-1.5", edge, lift(flat), TONE[view.state])}>
        {view.state === "paused" ? <Icon name="pause" size={flat ? 13 : 16} /> : null}
        <span className="font-number text-[length:min(var(--text-ui-sm),4.2vw)] leading-none tabular-nums">{c.time}</span>
        {c.progress !== null ? (
          <span className="absolute inset-x-0 bottom-0 h-[5px] bg-scrim/35">
            <span className="block h-full bg-primary" style={{ width: `${Math.round(c.progress * 100)}%` }} />
          </span>
        ) : null}
      </span>
      <span aria-hidden="true" className="whitespace-nowrap">
        {c.label}
      </span>
    </Link>
  );
}
