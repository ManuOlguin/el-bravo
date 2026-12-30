/** Contratos públicos de insignias (roadmap §5.6). */
import type { BadgeUnit } from "./units";

export type BadgeChange = {
  code: string;
  name: string;
  iconKey: string | null;
  levelBefore: number;
  levelAfter: number;
  progressBefore: number;
  progressAfter: number;
  nextThreshold: number | null;
  /** Desde dónde se cuenta lo que falta: el umbral del rango que ya tiene. */
  floor: number;
  /** Cuántos rangos tiene la insignia. */
  maxLevel: number;
  /** Qué se cuenta: "Faltan 95 min". */
  unit?: BadgeUnit | null;
};

export type UserBadgeView = {
  code: string;
  name: string;
  description: string;
  iconKey: string | null;
  level: number;
  maxLevel: number;
  progress: number;
  nextThreshold: number | null;
  achievedAt: Date | null;
  /** Qué se cuenta. `null` si la métrica no se conoce. */
  unit?: BadgeUnit | null;
  /** Umbral de cada nivel, ordenado. `achievedAt` solo viene con `withDates`, en los niveles ganados. */
  levels?: { level: number; threshold: number; achievedAt?: Date | null }[];
};
