/** De qué habla un módulo. green: entrenar · orange: constancia · blue: competencia · pink: la gente · gray: herramientas. */
export type Tone = "green" | "orange" | "blue" | "pink" | "gray";

/** Fondo del módulo. También cambia `text-on-tone` para todo lo que tenga adentro. */
export const toneClass: Record<Tone, string> = {
  green: "tone-green",
  orange: "tone-orange",
  blue: "tone-blue",
  pink: "tone-pink",
  gray: "tone-gray",
};
