"use client";
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { Button, Icon, IconButton, cn } from "@/src/components/ui";
import { useSheetHistory } from "@/src/lib/nav/back";
import { edgeSpeed, moved, placeUnder, slotAt } from "./order";
import type { Finger } from "./useHold";

export type SortRow = { key: string; name: string; /** "3 series" */ detail: string };
/** `finger`: se abrió manteniendo apretado y el dedo sigue ahí. Sin él, `key` es la fila que entra marcada. */
export type Sorting = { key: string; finger: Finger | null };

type Props = {
  rows: SortRow[];
  onMove(key: string, to: number): void;
  /** `dropped`: el que se movió manteniendo apretado, y con eso se terminó. */
  onClose(dropped?: string): void;
};

const GAP = 6;
const MIN_ROW = 56;
/** Moverse menos que esto todavía no es arrastrar. */
const SLOP = 6;
/** Lo que tarda la fila en acomodarse al soltarla. */
const SETTLE_MS = 220;

type Drag = { key: string; pointerId: number; pointerY: number; startY: number; /** Del borde de arriba de la fila al dedo. */ grab: number; active: boolean };

/** Todos los ejercicios achicados en una pantalla, para ordenarlos arrastrando o con flechas. */
export function SortDialog({ sorting, ...props }: Props & { sorting: Sorting | null }) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = sorting !== null;
  useSheetHistory(open, () => props.onClose());
  useEffect(() => {
    if (open) return;
    // Devuelve el foco a donde estaba.
    if (ref.current?.open) ref.current.close();
  }, [open]);
  // Que no se corra la pantalla de atrás.
  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const was = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = was;
    };
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label="Ordenar"
      tabIndex={-1}
      onClose={(e) => {
        // El evento llega un rato después: si ya se volvió a abrir (pasa al soltar), es viejo.
        if (e.target === ref.current && !ref.current.open) props.onClose();
      }}
      className="fixed inset-0 z-60 m-0 h-dvh max-h-none w-full max-w-none flex-col bg-bg p-0 text-fg outline-none open:flex"
    >
      {sorting ? <SortBody dialog={ref} sorting={sorting} {...props} /> : null}
    </dialog>
  );
}

function SortBody({ dialog, sorting, rows, onMove, onClose }: Props & { sorting: Sorting; dialog: React.RefObject<HTMLDialogElement | null> }) {
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [rowH, setRowH] = useState(MIN_ROW);
  const [picked, setPicked] = useState<string | null>(sorting.finger ? null : sorting.key);
  const [holding, setHolding] = useState(sorting.finger !== null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [y, setY] = useState(0);
  const [said, setSaid] = useState("");
  const live = useRef<Drag | null>(null);
  const step = rowH + GAP;
  const count = rows.length;
  const keys = rows.map((r) => r.key);
  const slot = drag?.active ? slotAt(y, step, count) : -1;
  const order = drag?.active ? moved(keys, drag.key, slot) : keys;

  /** Todas miden lo que la más alta: ningún nombre se corta. */
  const measure = () => {
    const names = [...(list.current?.querySelectorAll<HTMLElement>("[data-name]") ?? [])];
    return Math.ceil(Math.max(MIN_ROW, ...names.map((n) => n.offsetHeight + 18)));
  };

  // Con el dedo apoyado se abre sin hacerla modal: volver inerte lo de atrás le cortaría el toque. Al soltar pasa a serlo.
  useLayoutEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (holding) {
      d.show();
      // Si no, el foco (y su aro) cae en la primera fila, que no es la que se mueve.
      d.focus();
      return;
    }
    if (d.open) d.close();
    d.showModal();
    d.querySelector<HTMLElement>("[data-picked] button")?.focus();
  }, [dialog, holding]);

  // La fila aparece donde está el dedo. A mano y no con estado: lo de abajo mide dónde quedó en cuanto aparece.
  const place = useEffectEvent(() => {
    const height = measure();
    setRowH(height);
    const { finger, key } = sorting;
    const el = box.current;
    const ul = list.current;
    if (!finger || !el || !ul) return;
    const at = placeUnder(finger.y - el.getBoundingClientRect().top, keys.indexOf(key), height + GAP, count, el.clientHeight);
    ul.style.marginTop = `${at.pad}px`;
    ul.style.height = `${count * (height + GAP) - GAP}px`;
    el.scrollTop = at.scroll;
    begin({ key, pointerId: finger.pointerId, pointerY: finger.y, startY: finger.y, grab: height / 2, active: false }, height);
  });
  useLayoutEffect(() => place(), []);
  const remeasure = useEffectEvent(() => {
    if (!live.current) setRowH(measure());
  });
  useLayoutEffect(() => remeasure(), [picked]);
  useEffect(() => {
    const observer = new ResizeObserver(() => remeasure());
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const move = (key: string, to: number) => {
    if (to < 0 || to >= count || keys.indexOf(key) === to) return;
    onMove(key, to);
    setSaid(`${rows.find((r) => r.key === key)?.name}, lugar ${to + 1} de ${count}`);
  };

  const follow = (height = rowH) => {
    const d = live.current;
    if (!d || !list.current || !box.current) return;
    const top = list.current.getBoundingClientRect().top;
    // Sigue al dedo hasta el borde de lo que se ve; más allá estiraría la lista.
    const seen = box.current.getBoundingClientRect();
    const min = Math.min(-8, seen.top - top);
    const max = Math.max((count - 1) * (height + GAP) + 8, seen.bottom - top - height);
    setY(Math.max(min, Math.min(d.pointerY - top - d.grab, max)));
  };
  const begin = (d: Drag, height?: number) => {
    live.current = d;
    setDrag(d);
    if (d.active) setPicked(null);
    follow(height);
  };

  const onPointerMove = useEffectEvent((e: PointerEvent) => {
    const d = live.current;
    if (!d || e.pointerId !== d.pointerId) return;
    d.pointerY = e.clientY;
    if (!d.active && Math.abs(e.clientY - d.startY) > SLOP) {
      d.active = true;
      setDrag({ ...d });
    }
    follow();
  });
  const onRelease = useEffectEvent((e: PointerEvent) => {
    const d = live.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const top = list.current?.getBoundingClientRect().top ?? 0;
    const dropped = d.active && e.type === "pointerup";
    live.current = null;
    setDrag(null);
    if (dropped) move(d.key, slotAt(d.pointerY - top - d.grab, step, count));
    if (!holding) return;
    // Mover y soltar termina. Soltar sin mover la deja abierta, para seguir ordenando.
    if (dropped) setTimeout(() => onClose(d.key), SETTLE_MS);
    else setHolding(false);
  });
  const onTouchMove = useEffectEvent((e: TouchEvent) => {
    if (live.current && e.cancelable) e.preventDefault();
  });
  // En `window`: al mantener apretado, el dedo sigue siendo de la tarjeta que quedó debajo.
  useEffect(() => {
    const listening = new AbortController();
    const { signal } = listening;
    window.addEventListener("pointermove", (e) => onPointerMove(e), { signal });
    window.addEventListener("pointerup", (e) => onRelease(e), { signal });
    window.addEventListener("pointercancel", (e) => onRelease(e), { signal });
    window.addEventListener("touchmove", (e) => onTouchMove(e), { signal, passive: false });
    return () => listening.abort();
  }, []);

  // Con el dedo cerca del borde la lista corre sola.
  const tick = useEffectEvent(() => {
    const el = box.current;
    if (!live.current?.active || !el) return;
    const seen = el.getBoundingClientRect();
    const before = el.scrollTop;
    el.scrollTop += edgeSpeed(live.current.pointerY, seen.top, seen.bottom);
    if (el.scrollTop !== before) follow();
  });
  const dragging = !!drag?.active;
  useEffect(() => {
    if (!dragging) return;
    let id = requestAnimationFrame(function loop() {
      tick();
      id = requestAnimationFrame(loop);
    });
    return () => cancelAnimationFrame(id);
  }, [dragging]);
  // Un golpecito cada vez que cambia de lugar, donde el teléfono vibra desde la web.
  useEffect(() => {
    if (slot >= 0) navigator.vibrate?.(8);
  }, [slot]);

  return (
    <>
      <div className="mx-auto w-full max-w-screen-sm shrink-0 px-5 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-2">
        <h2 className="font-title text-ui-lg">Ordenar</h2>
      </div>
      <div ref={box} className="mx-auto min-h-0 w-full max-w-screen-sm flex-1 overflow-x-hidden overflow-y-auto overscroll-contain px-[16px] py-2">
        <ul ref={list} className="@container relative" style={{ height: count * step - GAP }}>
          {rows.map((r) => {
            const at = order.indexOf(r.key);
            const lifted = drag?.key === r.key;
            const isPicked = picked === r.key;
            const soft = lifted ? "text-surface-2" : "text-on-tone";
            return (
              <li
                key={r.key}
                data-lifted={lifted || undefined}
                data-picked={isPicked || undefined}
                style={{ height: rowH, transform: `translateY(${lifted ? y : at * step}px)${lifted ? " scale(1.02)" : ""}` }}
                className={cn(
                  "absolute inset-x-0 top-0 flex items-center gap-1 rounded-key pl-1.5 select-none [-webkit-touch-callout:none]",
                  lifted ? "z-2 bg-fg text-bg shadow-card" : "bg-surface-1 transition-transform duration-200 ease-out",
                  isPicked && "outline-2 -outline-offset-2 outline-outline"
                )}
              >
                <button
                  type="button"
                  aria-pressed={isPicked}
                  aria-label={`${r.name}, lugar ${at + 1} de ${count}`}
                  className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-key text-left"
                  onClick={() => setPicked(isPicked ? null : r.key)}
                  onKeyDown={(e) => {
                    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
                    e.preventDefault();
                    move(r.key, at + (e.key === "ArrowUp" ? -1 : 1));
                  }}
                >
                  <span className={cn("w-[28px] shrink-0 text-center font-number text-[min(var(--text-ui-sm),20px)]", soft)}>{at + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span data-name className="block text-[min(var(--text-ui-sm),21px)] leading-tight font-bold break-words">
                      {r.name}
                    </span>
                  </span>
                  {/* Con letra grande manda el nombre. */}
                  <span className={cn("hidden shrink-0 text-ui-xs @min-[17rem]:block", soft)}>{r.detail}</span>
                </button>
                {isPicked ? (
                  <span className="flex shrink-0">
                    {/* `aria-disabled` y no `disabled`: en la punta el botón no pierde el foco. */}
                    <IconButton icon="arrow-up" label={`Subir ${r.name}`} aria-disabled={at === 0} onClick={() => move(r.key, at - 1)} className="h-[48px] min-h-0 w-[44px] min-w-0 p-0 aria-disabled:opacity-40" />
                    <IconButton icon="arrow-down" label={`Bajar ${r.name}`} aria-disabled={at === count - 1} onClick={() => move(r.key, at + 1)} className="h-[48px] min-h-0 w-[44px] min-w-0 p-0 aria-disabled:opacity-40" />
                  </span>
                ) : (
                  // Para el dedo y el mouse. Quien no arrastra toca la fila.
                  <span
                    aria-hidden="true"
                    data-grip
                    className={cn("grid h-full w-[48px] shrink-0 cursor-grab touch-none place-items-center rounded-key", soft)}
                    onPointerDown={(e) => {
                      if (e.button !== 0 || live.current) return;
                      e.preventDefault();
                      const top = e.currentTarget.parentElement!.getBoundingClientRect().top;
                      begin({ key: r.key, pointerId: e.pointerId, pointerY: e.clientY, startY: e.clientY, grab: e.clientY - top, active: true });
                    }}
                  >
                    <Icon name="grip" size={22} />
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div hidden={holding} className="mx-auto w-full max-w-screen-sm shrink-0 px-4 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
        <p className="mb-2 text-center text-ui-xs text-fg-muted">Arrastrá, o tocá uno para usar las flechas.</p>
        <Button size="lg" fullWidth onClick={() => onClose()}>
          Listo
        </Button>
      </div>
      <p aria-live="polite" className="sr-only">
        {said}
      </p>
    </>
  );
}
