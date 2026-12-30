import type { ActionResult } from "@/src/server/http/result";

/** Sin red una acción no responde: rechaza. Acá pasa a ser un error más, para avisar y dejar todo como estaba. */
export const orOffline = <T>(action: Promise<ActionResult<T>>): Promise<ActionResult<T>> =>
  action.catch(() => ({ ok: false, error: "No pudimos conectarnos. Probá de nuevo." }));
