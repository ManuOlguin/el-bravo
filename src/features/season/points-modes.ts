import type { PointsVisibility } from "@/src/server/seasons/visibility-core";

/** Quién ve los puntos mientras se juega. El asistente y las reglas dicen lo mismo. */
export const POINTS_MODES: { id: PointsVisibility; name: string; detail: string }[] = [
  { id: "all", name: "Todos", detail: "Todos ven todo." },
  { id: "chase", name: "Al de arriba", detail: "Ves tus puntos, tu puesto y a cuánto estás del de arriba." },
  { id: "hidden", name: "Nadie", detail: "Cada uno ve solo sus puntos." },
];
