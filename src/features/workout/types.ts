/** Tipos compartidos entre las pantallas (cliente) y las lecturas del servidor de W2-1. */
import type { ScoringEffect } from "@/src/server/scoring/types";
import type { BadgeChange } from "@/src/server/badges/types";
import type { DropStep } from "@/src/lib/sets";
import type { StandingsView, ViewRow } from "@/src/server/seasons/visibility";
import type { WorkoutPoints } from "./points-breakdown";
import type { SetKind } from "./state";

export type CategoryOption = { id: string; slug: string; name: string; usesExercises: boolean };

export type PreviousSet = DropStep & { kind: SetKind; drops: DropStep[] };

/** Una vez que se hizo una serie de una rutina. */
export type SetHistoryEntry = PreviousSet & { activityId: string; localDate: string };

/** Nota que dejó el usuario en un ejercicio al entrenar. */
export type NoteEntry = { activityId: string; localDate: string; note: string };

/** `RoutineExercise.id` → sus notas, la más nueva primero. */
export type NotesLog = Record<string, NoteEntry[]>;

export type RoutineOption = { id: string; name: string; exerciseCount: number; setCount: number; /** Fecha local de la última vez. */ lastUsedAt: string | null };

/** Lo que devuelven create/update para la pantalla de resultado. */
export type SubmitOutcome = {
  activityId: string;
  effects: { scoring: ScoringEffect[]; badges: BadgeChange[] };
  sharedDaySeasonIds: string[];
  replayed: boolean;
  /** Ya estaba guardado, con otra cosa: se actualizó con lo último (`mustUpdate`). */
  updated?: boolean;
  /** La rutina ya no existe: quedó guardado sin ella. */
  routineGone?: boolean;
  /** Solo al crear (no en ediciones ni reintentos): datos extra para la secuencia de festejo. */
  celebration?: Celebration | null;
};

/** Récord personal de peso logrado en este entrenamiento. */
export type NewRecord = { exerciseId: string; exerciseName: string; weightKg: number; reps: number | null; previousKg: number };

/** Lo que la secuencia de festejo necesita además de los efectos de puntos e insignias. */
export type Celebration = {
  /** El entrenamiento es de hoy, en la zona de la persona. */
  today: boolean;
  /** Cuántos entrenamientos lleva el usuario, contando este. */
  workoutNumber: number;
  /** Semana del entrenamiento, solo si es la semana en curso. `days` y `today` son lo que recibe `weekDaysView`. */
  week: {
    /** `thisWeek.done`: días desde el corte, entrenamientos antes (`countsDays`). */
    done: number;
    goal: number;
    countsDays: boolean;
    /** Este entrenamiento sumó a la semana: contando días, el segundo del mismo día no. */
    counted: boolean;
    justMet: boolean;
    perfectStreak: number;
    days: { date: string; count: number }[];
    today: string;
  } | null;
  records: NewRecord[];
  /**
   * Por temporada: las filas del ranking alrededor del usuario (él y sus vecinos, después de este
   * entrenamiento) y los nombres de quienes pasó, si subió de puesto.
   */
  standings: SeasonStandingWindow[];
  /** Por temporada: total, desglose y minutos del día. */
  points: WorkoutPoints[];
};

/** Una fila destapada de `standingsView`: sirve tal cual para `StandingRow`. */
export type MiniStanding = ViewRow & { rank: number; points: number };

/** Tu lugar con los puntos tapados: vos y, en `chase`, quien tenés arriba. `passed`: a quién le ganaste el puesto. */
export type MaskedPlace = { mode: "chase" | "hidden"; me: ViewRow; above: StandingsView["above"]; passed: string | null; totalWeeks: number };

/** `ahead`: quien quedó justo arriba, con la diferencia de ahora y la de antes. `rows` vacía si el modo tapa los puestos. */
export type SeasonStandingWindow = {
  seasonId: string;
  meId: string;
  weeklyGoal: number;
  rows: MiniStanding[];
  /** Para el cara a cara (`duelRivals`). */
  rivals: Pick<MiniStanding, "who" | "points">[];
  passed: string[];
  ahead: { name: string; gap: number; gapBefore: number } | null;
  /** Reemplaza a las filas cuando el modo tapa los puntos. */
  place: MaskedPlace | null;
};
