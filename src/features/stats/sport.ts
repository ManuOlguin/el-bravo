/** El dibujo y el verde de cada actividad en Stats. Con `slug` desconocido, el genérico. */
import type { CoverColor } from "@/src/components/game";
import type { IconName } from "@/src/components/ui";

type Sport = { icon: IconName; color: CoverColor };

const SPORTS: Record<string, Sport> = {
  strength: { icon: "sport-strength", color: "emerald" },
  calisthenics: { icon: "sport-strength", color: "emerald" },
  crossfit: { icon: "sport-strength", color: "emerald" },
  running: { icon: "sport-running", color: "leaf" },
  trail_running: { icon: "sport-running", color: "leaf" },
  football: { icon: "sport-football", color: "emerald" },
  cycling: { icon: "sport-cycling", color: "olive" },
  indoor_cycling: { icon: "sport-cycling", color: "olive" },
  yoga_pilates: { icon: "sport-yoga", color: "sage" },
  swimming: { icon: "sport-swimming", color: "petrol" },
  water_sports: { icon: "sport-swimming", color: "petrol" },
  walking_trekking: { icon: "sport-walking", color: "olive" },
  rowing: { icon: "sport-rowing", color: "petrol" },
  other: { icon: "sport-other", color: "sage" },
};

export const sportFor = (slug: string | undefined): Sport => SPORTS[slug ?? ""] ?? { icon: "sport-generic", color: "sage" };
export const times = (n: number) => (n === 1 ? "1 vez" : `${n} veces`);
