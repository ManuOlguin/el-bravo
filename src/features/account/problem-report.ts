/** "Contanos un problema": qué viaja, el borrador y cómo se nombra la pantalla. Sin servidor: lo usan los dos lados. */
import { z } from "zod";

export const REPORT_MAX = 4000;

export const problemReportSchema = z.object({
  text: z
    .string({ error: "Escribí qué pasó antes de enviarlo." })
    .trim()
    .min(1, { error: "Escribí qué pasó antes de enviarlo." })
    .max(REPORT_MAX, { error: "Es muy largo. Contalo en menos de 4000 caracteres." }),
  /** Ruta sin parámetros: pueden llevar códigos de invitación o tokens. */
  route: z.string().max(191).regex(/^\/[^?#]*$/),
  mediaKey: z.string().max(191).optional(),
});
export type ProblemReportInput = z.input<typeof problemReportSchema>;

/** `?from=` llega de la URL: solo una ruta de la app, sin parámetros. `null` si no vino o no sirve. */
export function reportRoute(from: string | undefined): string | null {
  if (!from || !/^\/(?![/\\])/.test(from)) return null;
  return from.split(/[?#]/)[0].slice(0, 191);
}

const SCREENS: [RegExp, string][] = [
  [/^\/home$/, "Inicio"],
  [/^\/group\/[^/]+\/season/, "Temporada"],
  [/^\/groups?(\/|$)/, "Grupos"],
  [/^\/(routines\/[^/]+|workout)\/live$/, "Entrenamiento en vivo"],
  [/^\/routines(\/|$)/, "Rutinas"],
  [/^\/workout\/new$/, "Registrar entrenamiento"],
  [/^\/workout(\/|$)/, "Entrenamiento"],
  [/^\/stats(\/|$)/, "Stats"],
  [/^\/(profile|u)(\/|$)/, "Perfil"],
  [/^\/notifications$/, "Notificaciones"],
  [/^\/settings(\/|$)/, "Ajustes"],
  [/^\/help(\/|$)/, "Ayuda"],
];

export function screenName(route: string): string {
  return SCREENS.find(([re]) => re.test(route))?.[1] ?? route;
}

/** La key de la foto recién subida, a partir de su dirección pública. El servidor vuelve a comprobar que sea tuya. */
export const reportPhotoKey = (url: string) => url.slice(url.lastIndexOf("reports/"));
