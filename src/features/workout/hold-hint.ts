/** "Para quitar una serie, mantené apretado su número.": una sola vez por dispositivo, en `localStorage`. Puro, sin DOM. */
export const HOLD_HINT_KEY = "elbravo:hold-set-hint";
export const HOLD_HINT = "Para quitar una serie, mantené apretado su número.";

/** Cuánto tiene que pasar sin que toquen nada. */
export const QUIET_MS = 700;

type KV = { getItem(k: string): string | null; setItem(k: string, v: string): void };

/** Sin almacenamiento no: no habría cómo apagarlo. */
export function hintPending(storage: KV | null): boolean {
  try {
    return storage !== null && storage.getItem(HOLD_HINT_KEY) === null;
  } catch {
    return false;
  }
}

/** `false` si no se pudo anotar: entonces no hay que mostrarlo. */
export function markHintShown(storage: KV | null): boolean {
  try {
    storage?.setItem(HOLD_HINT_KEY, "1");
    return storage !== null;
  } catch {
    return false;
  }
}

export type HintMoment = {
  /** Desde el último toque, tecla o scroll. */
  quietMs: number;
  /** Hay un dedo apoyado. */
  touching: boolean;
  /** El foco está en un campo. */
  typing: boolean;
  dialogOpen: boolean;
  toastUp: boolean;
  /** Se ve el número de alguna serie, sin nada encima. */
  setInView: boolean;
  pageVisible: boolean;
};

/** Con una serie a la vista y nunca en el medio de otra cosa. */
export const canShowHint = (m: HintMoment) => m.pageVisible && m.setInView && !m.touching && !m.typing && !m.dialogOpen && !m.toastUp && m.quietMs >= QUIET_MS;
