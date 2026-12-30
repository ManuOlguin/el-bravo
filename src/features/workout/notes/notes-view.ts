/** La ayuda del campo público. `audience` es el texto de "Lo ven A, B y N más." (o `null` si todavía no lo ve nadie). */
export function publicHelp(audience: string | null): string {
  if (!audience) return "La van a ver con el entrenamiento quienes te sigan y la gente de tus grupos.";
  return audience.replace(/^Lo (ven?) /, (_, verb: string) => `La ${verb} con el entrenamiento `);
}

/** Hasta `max` caracteres, sin dejar medio emoji al final. */
export const clip = (text: string, max: number): string => text.slice(0, max).replace(/[\uD800-\uDBFF]$/, "");

export const PUBLIC_PLACEHOLDER = "Contales cómo te fue";
export const PRIVATE_PLACEHOLDER = "Algo para la próxima: qué subir, qué dolió…";

