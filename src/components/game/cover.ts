import { pickIndex } from "@/src/components/ui/pick";
import type { MuscleWeight, RoutineRef } from "./types";

export const COVER_COLORS = ["emerald", "olive", "petrol", "leaf", "sage"] as const;
export const COVER_FIGURES = ["legs", "push", "pull", "arms", "core", "full", "cardio", "wave"] as const;
export type CoverColor = (typeof COVER_COLORS)[number];
export type CoverFigure = (typeof COVER_FIGURES)[number];
/** El fondo y los colores de cada portada los define W0-A en `app/globals.css`. Escritas enteras: Tailwind las busca así. */
export const coverClass: Record<CoverColor, string> = {
  emerald: "cover-emerald",
  olive: "cover-olive",
  petrol: "cover-petrol",
  leaf: "cover-leaf",
  sage: "cover-sage",
};
export type Cover = { color: CoverColor; figure: CoverFigure };

type Family = "legs" | "push" | "pull" | "arms" | "core";
/** Con empate gana la que está antes. */
const FAMILIES: Family[] = ["legs", "push", "pull", "arms", "core"];
const FAMILY_OF: Record<string, Family> = { legs: "legs", chest: "push", shoulders: "push", back: "pull", arms: "arms", core: "core" };
/** Desde qué parte del total cuentan las piernas y el torso para decir "cuerpo completo". */
const FULL_BODY_SHARE = 0.15;

/** El orden importa: "full body de piernas" es cuerpo completo y "movilidad de hombros", movilidad. */
const WORDS: [RegExp, CoverFigure][] = [
  [/full|cuerpo|completo|total/, "full"],
  [/movilidad|yoga|estira|elonga/, "wave"],
  [/pierna|glute|cuadri|sentadilla|femoral|gemelo|isquio/, "legs"],
  [/tiron|espalda|remo|dominada|pull/, "pull"],
  [/empuje|pecho|press|hombro|push/, "push"],
  [/brazo|bicep|tricep|curl/, "arms"],
  [/core|abdom|plancha/, "core"],
  [/cardio|hiit|circuito|intervalo|funcional/, "cardio"],
];

export function figureFromMuscles(muscles: MuscleWeight[]): CoverFigure | null {
  const sum: Record<Family, number> = { legs: 0, push: 0, pull: 0, arms: 0, core: 0 };
  for (const { groupKey, weight } of muscles) {
    const family = FAMILY_OF[groupKey];
    if (family && weight > 0) sum[family] += weight;
  }
  const total = FAMILIES.reduce((acc, f) => acc + sum[f], 0);
  if (total === 0) return null;
  const top = FAMILIES.reduce((best, f) => (sum[f] > sum[best] ? f : best));
  if (sum[top] > total / 2) return top;
  if (sum.legs >= total * FULL_BODY_SHARE && sum.push + sum.pull >= total * FULL_BODY_SHARE) return "full";
  return top;
}

/** Para `RoutineSummary.groupKeys`, que hoy no trae pesos: todos valen igual. */
export const evenMuscles = (groupKeys: string[]): MuscleWeight[] => groupKeys.map((groupKey) => ({ groupKey, weight: 1 }));

export function figureFromName(name: string): CoverFigure | null {
  const clean = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return WORDS.find(([pattern]) => pattern.test(clean))?.[1] ?? null;
}

/** La figura sale de los músculos; sin ellos, del nombre; si no alcanza, del id. El color, siempre del id. */
export function coverFor({ id, name, muscles = [] }: RoutineRef): Cover {
  return {
    color: COVER_COLORS[pickIndex(id, "b106", COVER_COLORS.length)],
    figure: figureFromMuscles(muscles) ?? figureFromName(name) ?? COVER_FIGURES[pickIndex(id, "figura", COVER_FIGURES.length)],
  };
}
