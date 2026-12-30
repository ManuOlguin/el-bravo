import { awaitingResults, resultsVisible, type SeasonSummary } from "./types";

/** Clasifica las temporadas de un grupo (puro sobre los resúmenes). */
export function classifySeasons(seasons: SeasonSummary[]) {
  const byEndDesc = (a: SeasonSummary, b: SeasonSummary) => b.endDate.localeCompare(a.endDate) || a.id.localeCompare(b.id);
  const active = seasons.find((s) => s.status === "active") ?? null;
  const pending = seasons.filter(awaitingResults).sort(byEndDesc)[0] ?? null;
  const upcoming =
    seasons.filter((s) => s.status === "upcoming").sort((a, b) => a.startDate.localeCompare(b.startDate) || a.id.localeCompare(b.id))[0] ?? null;
  return { current: active ?? pending, upcoming, past: seasons.filter(resultsVisible).sort(byEndDesc) };
}
