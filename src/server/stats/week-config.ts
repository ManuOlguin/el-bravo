import { weekKeyOfLocalDate } from "@/src/lib/time";

/**
 * Lunes desde el que la semana personal cuenta días y no entrenamientos (A4). `null`: todavía no se publicó.
 * Se fija en el commit de publicación. Es el lunes de la semana en que se publicó y no el siguiente: nadie tenía
 * dos entrenamientos en un día, así que la semana en curso no cambió. Ya no se cambia ni se borra: recalcularía
 * rachas e insignias ya ganadas (`one-week-rule.int.test.ts`).
 */
export const WEEK_COUNTS_DAYS_FROM: string | null = "2026-12-28";

export function isMonday(v: string): boolean {
  const isDate = /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
  return isDate && weekKeyOfLocalDate(v) === v;
}

/** La base de un worktree en el MySQL de esta máquina, como en `scripts/data/lib/cli.ts`: otro puerto puede ser un túnel. */
const LOCAL_DB = /^mysql:\/\/[^@/]*@(localhost|127\.0\.0\.1|\[::1\])(:3306)?\/elbravo_/;

/**
 * La variable `WEEK_COUNTS_DAYS_FROM` solo reemplaza a la constante contra una base local: desarrollo, tests y
 * e2e (que corren el build de producción, por eso no alcanza con mirar `NODE_ENV`). Con cualquier otra base,
 * también desde un script, una variable distinta de la constante es un error.
 */
export function resolveWeekCut(constant: string | null, variable: string | undefined, databaseUrl: string | undefined): string | null {
  const wanted = variable?.trim();
  if (!wanted || wanted === constant) return constant;
  if (!LOCAL_DB.test(databaseUrl ?? "")) {
    throw new Error(`Sacá WEEK_COUNTS_DAYS_FROM del entorno: fuera de una base local vale la constante de week-config.ts (${constant ?? "sin fijar"}), no "${wanted}".`);
  }
  if (!isMonday(wanted)) throw new Error(`WEEK_COUNTS_DAYS_FROM tiene que ser un lunes AAAA-MM-DD, no "${wanted}".`);
  return wanted;
}

/** Se lee en cada llamada para que un test pueda cambiarlo. */
export const weekCountsDaysFrom = () => resolveWeekCut(WEEK_COUNTS_DAYS_FROM, process.env.WEEK_COUNTS_DAYS_FROM, process.env.DATABASE_URL);

// Al cargar: una variable que no corresponde frena el build o el arranque, no una pantalla a mitad de camino.
weekCountsDaysFrom();
