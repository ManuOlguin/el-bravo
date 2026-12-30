import { cn } from "@/src/components/ui";
import type { SetKind } from "./state";

/**
 * Columnas de una serie: tipo, vez pasada, kilos, repeticiones y tilde. Los campos miden 44 px o más de ancho a 320.
 * La primera es angosta a propósito: el botón del tipo (44 px) sobresale hacia el margen.
 */
export const setColumns =
  "grid items-center gap-1 p-1.5 grid-cols-[30px_minmax(0,1fr)_60px_46px_46px] min-[360px]:gap-[5px] min-[360px]:grid-cols-[36px_minmax(0,1fr)_66px_52px_52px]";

/** Al registrar algo ya hecho no hay vez pasada ni tilde: tipo, kilos y repeticiones. */
export const logColumns = "grid grid-cols-[44px_minmax(0,1fr)_minmax(0,1fr)] items-center gap-2";

/** El campo de kilos o repeticiones. Lo sugerido (la vez pasada) va con borde cortado y en cursiva: no está cargado. */
export const setField = (o: { done?: boolean } = {}) =>
  cn(
    "h-12 rounded-[14px] border-2 bg-well px-0.5 text-ui-md text-fg",
    o.done ? "border-transparent bg-transparent" : "border-outline",
    "placeholder:font-medium placeholder:italic placeholder:text-fg-muted placeholder-shown:border-dashed placeholder-shown:border-fg-muted",
    "aria-invalid:border-3 aria-invalid:border-dashed aria-invalid:border-fg"
  );

/** Un tinte por tipo de serie, sobre el gris de la tarjeta: en el detalle de la rutina y en vivo. El rojo no: es solo para borrar y errores. */
export const ROW_TONE: Record<SetKind, string> = {
  normal: "bg-fg/7",
  warmup: "bg-orange/12",
  approach: "bg-green/12",
  drop: "bg-blue-bright/12",
  failure: "bg-pink/12",
};
/** Una de cada dos normales: apenas otro gris, para seguir la fila con el ojo. */
export const ROW_ALT = "bg-fg/5";
export const rowTone = (kind: SetKind, alt: boolean) => (alt ? ROW_ALT : ROW_TONE[kind]);

/** La serie mientras se la mantiene apretada: clara y levantada, como el ejercicio que se levanta al ordenar. */
export const heldRow =
  "relative z-2 bg-fg text-bg shadow-[0_10px_26px_4px_rgb(0_0_0/0.55)] ring-fg [&_[data-set-hold]_button]:text-bg [&_input]:bg-transparent [&_input]:text-bg [&_input]:placeholder:text-bg [&_span]:text-bg";

/** Cuáles llevan el otro fondo: las normales seguidas alternan y arrancan de nuevo después de una especial. */
export function altRows(sets: { kind: SetKind }[]): boolean[] {
  let run = 0;
  return sets.map((s, i) => {
    run = s.kind === "normal" && sets[i - 1]?.kind === "normal" ? run + 1 : 0;
    return run % 2 === 1;
  });
}
