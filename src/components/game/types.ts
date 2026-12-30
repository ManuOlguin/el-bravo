import type { Who } from "@/src/components/ui";

/** Grupo muscular y cuánto pesa en la rutina. `groupKey` es uno de `GROUP_KEYS` (`src/features/exercises/types.ts`). */
export type MuscleWeight = { groupKey: string; weight: number };

/** Lo que una pieza necesita de una rutina. Sin `muscles`, la portada sale del nombre. */
export type RoutineRef = { id: string; name: string; muscles?: MuscleWeight[] };

export type RoutineState = "next" | "normal" | "in-progress" | "done-today" | "never";

/** Mismos valores que el contrato 5.5. Acá no se importa nada del servidor. */
export type StandingState = "active" | "left" | "disqualified";

/** Lo que una fila usa de `ViewRow` (contrato 5.5). Un `ViewRow` entero sirve tal cual. */
export type StandingData = {
  who: Who;
  /** Falso para una cuenta eliminada: sin cara y sin link. */
  hasProfile: boolean;
  state: StandingState;
  /** `null`: el modo lo tapa. */
  rank: number | null;
  points: number | null;
  weekDays: number;
  /** Una entrada por semana empezada. La pasa la pantalla por `weekMarks`. */
  weeksMet: boolean[];
  totalDays: number | null;
};

/** Mismos valores que `WeekState` de `src/features/season/data.ts`. */
export type WeekMark = "met" | "missed" | "current" | "future";
