/** El entrenamiento en blanco no sale de una rutina: su borrador usa esta clave fija donde los demás llevan el id de la rutina. */
export const BLANK_LIVE_ID = "blank";
export const BLANK_LIVE_HREF = "/workout/live";

/** La pantalla en vivo de un entrenamiento guardado en el teléfono. `id` es el final de su clave (`workout-draft:live:<id>`). */
export const liveHref = (id: string): string => (id === BLANK_LIVE_ID ? BLANK_LIVE_HREF : `/routines/${id}/live`);
