/** Lo que se está escribiendo en "Contanos un problema". Solo en el navegador. */
const DRAFT_KEY = "elbravo:problem-report";

/* El borrador sobrevive a salir y volver. Si el navegador no deja guardar, queda en memoria. */
let draft: string | null = null;
const listeners = new Set<() => void>();

export function readReportDraft(): string {
  if (draft === null) {
    try {
      draft = sessionStorage.getItem(DRAFT_KEY) ?? "";
    } catch {
      draft = "";
    }
  }
  return draft;
}

export function writeReportDraft(text: string) {
  draft = text;
  try {
    if (text) sessionStorage.setItem(DRAFT_KEY, text);
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // Sin lugar o sin permiso: alcanza con la memoria.
  }
  listeners.forEach((l) => l());
}

export function subscribeReportDraft(onChange: () => void) {
  listeners.add(onChange);
  return () => void listeners.delete(onChange);
}

/** Al cerrar sesión: quien entre después en este teléfono no tiene que verlo. */
export const clearReportDraft = () => writeReportDraft("");
