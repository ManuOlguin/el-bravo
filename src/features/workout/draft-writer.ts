import type { WorkoutDraft } from "./state";

/** Escribe el borrador con una pausa corta. `flush` escribe ya lo pendiente; `cancel` lo descarta. */
export function createDraftWriter(write: (key: string, draft: WorkoutDraft) => void, delayMs = 250) {
  let pending: { key: string; draft: WorkoutDraft } | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cancel = () => {
    clearTimeout(timer);
    pending = null;
  };
  const flush = () => {
    const p = pending;
    cancel();
    if (p) write(p.key, p.draft);
  };
  const schedule = (key: string, draft: WorkoutDraft) => {
    clearTimeout(timer);
    pending = { key, draft };
    timer = setTimeout(flush, delayMs);
  };
  return { schedule, flush, cancel };
}
