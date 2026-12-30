import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** Quién puede leer la tabla sin pasar por `visibility.ts`, y por qué. */
const ALLOWED: Record<string, string> = {
  "src/server/stats/history.ts": "historial propio",
  "src/server/badges/load.ts": "insignias; solo temporadas publicadas",
  "src/server/badges/award.ts": "solo quiénes compitieron, para recalcularles las insignias",
  "src/server/notifications/emit.ts": "arma el plan; filtra por modo antes de mandar",
  "src/features/workout/server/queries.ts": "efectos propios; la acción los filtra con visibleScoringEffects",
  "src/features/workout/server/points.ts": "los puntos de un entrenamiento; los ajenos, solo de `openSeasonIds`",
  "src/features/season/board-data.ts": "días entrenados por semana, sin puntos; se lee si la tabla no está sellada",
  "src/features/season/results-data.ts": "números del grupo y ganadores; lo que se tapa sale en `null`",
  "src/features/profile/data.ts": "premios de temporadas publicadas",
  "src/features/group/page-data.ts": "tu semana; los ganadores de las publicadas",
};
const DIRECT =
  /\b(seasonStanding|scoreEntry|seasonAwardWinner)\.|\b(standings|scoreEntries): \{ (select|where)|\b(getSeasonStandings|getInactiveStandings|getActivityPoints)\(/;

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.posix.join(dir, e.name);
    if (e.isDirectory()) return p === "app/dev" || p === "src/server/scoring" || p === "src/server/seasons" ? [] : files(p);
    return /\.tsx?$/.test(e.name) && !e.name.includes(".test.") ? [p] : [];
  });
}

describe("la tabla de la temporada se lee por un solo lugar", () => {
  it("ningún archivo nuevo la lee directo", () => {
    const direct = [...files("src"), ...files("app")].filter((f) => DIRECT.test(readFileSync(f, "utf8")));
    expect(direct.filter((f) => !(f in ALLOWED))).toEqual([]);
    expect(Object.keys(ALLOWED).filter((f) => !direct.includes(f)), "excepciones que ya no hacen falta").toEqual([]);
  });
});
