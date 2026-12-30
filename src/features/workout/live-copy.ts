/** Textos del entrenamiento en vivo. `name` es la rutina; `null` en un entrenamiento en blanco, que no tiene nombre. */
export const liveTitle = (name: string | null): string => name ?? "Entrenamiento";

export const finishTitle = (name: string | null, done: number): string =>
  done === 0 ? "Todavía no hiciste ninguna serie" : name ? `¿Terminamos ${name}?` : "¿Terminamos el entrenamiento?";

/** Qué pasa con lo hecho y con lo que faltó. En blanco no hay rutina que pueda cambiar. */
export function keptText(name: string | null, done: number, total: number): string {
  const kept = done === 1 ? "Guardamos la serie hecha." : `Guardamos las ${done} series hechas.`;
  const rest = total - done;
  const left = rest === 0 ? "" : rest === 1 ? " La otra queda sin hacer." : ` Las otras ${rest} quedan sin hacer.`;
  return `${kept}${left}${name === null ? "" : " Tu rutina no cambia."}`;
}

export const discardTitle = (name: string | null): string => (name ? `¿Descartar ${name}?` : "¿Descartar el entrenamiento?");
export const discardedText = (name: string | null): string => (name ? `Descartaste ${name}.` : "Descartaste el entrenamiento.");
export const forgottenText = (name: string | null): string => (name ? `${name} quedó abierto.` : "El entrenamiento quedó abierto.");

/** Al tocar un "Empezar" apagado. */
export const startBlockedText = (name: string | null): string =>
  name ? `Estás entrenando ${name}. Terminalo para empezar otra.` : "Estás entrenando. Terminá ese entrenamiento para empezar otra.";
