import type { RoutineState } from "./types";

/** Qué dice el botón que empieza la rutina. */
export function routineAction(state: RoutineState): "Seguir" | "Repetir" | "Empezar" {
  if (state === "in-progress") return "Seguir";
  return state === "done-today" ? "Repetir" : "Empezar";
}
