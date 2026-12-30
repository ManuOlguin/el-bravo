// Sin "use client": lo usan también los Server Components.
import type { IconName } from "@/src/components/ui";

const ICONS: Record<string, IconName> = {
  strength: "sport-strength",
  calisthenics: "sport-strength",
  crossfit: "sport-strength",
  running: "sport-running",
  trail_running: "sport-running",
  cycling: "sport-cycling",
  indoor_cycling: "sport-cycling",
  yoga_pilates: "sport-yoga",
  swimming: "sport-swimming",
  water_sports: "sport-swimming",
  walking_trekking: "sport-walking",
  football: "sport-football",
  rowing: "sport-rowing",
  other: "sport-other",
};

/** El ícono de una actividad por su `ActivityCategory.slug`. Lo que no tiene dibujo propio usa el genérico. */
export const categoryIcon = (slug: string | null | undefined): IconName => (slug ? ICONS[slug] : undefined) ?? "sport-generic";
