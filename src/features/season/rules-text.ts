/** Las reglas de una temporada en palabras, con los valores de ESA temporada. Los puntos salen del motor. */
import { plural } from "@/src/lib/plural";
import { formatDuration, weekKeysBetween } from "@/src/lib/time";
import { SEASON_AWARD_INFO } from "@/src/server/scoring/awards";
import { dayPoints } from "@/src/server/scoring/compute";
import { weekTarget } from "@/src/server/scoring/compute";
import { formatWeight } from "./format";
import { scoringRulesOf, type SeasonRulesView, type SeasonSummary } from "./types";

export type RuleItem = { title: string; value: string; note: string };

type Dates = Pick<SeasonSummary, "startDate" | "endDate">;

/** En una semana cortada el motor pide solo los días que entran. Se nombra cuando son menos que el objetivo. */
function shortWeeks(goal: number, { startDate, endDate }: Dates): string[] {
  const keys = weekKeysBetween(startDate, endDate);
  const first = keys[0];
  const last = keys[keys.length - 1];
  const weeks: [string, string][] = first === last ? [[first, "La temporada dura menos de una semana"]] : [[first, "La primera semana es más corta"], [last, "La última semana es más corta"]];
  return weeks.flatMap(([key, text]) => {
    const target = weekTarget({ weeklyGoal: goal, startDate, endDate }, key);
    return target < goal ? [`${text}: alcanza con ${plural(target, "día", "días")}.`] : [];
  });
}

/** La racha suma `step` más cada semana seguida, desde la segunda y hasta `cap`. */
function streakItem(title: string, step: number, cap: number, week: string): RuleItem[] {
  if (step <= 0 || cap <= 0) return [];
  if (step >= cap) return [{ title, value: `+${cap}`, note: `Por cada ${week}, desde la segunda.` }];
  const bonuses: number[] = [];
  for (let n = 1; n <= 3 && bonuses[bonuses.length - 1] !== cap; n++) bonuses.push(Math.min(n * step, cap));
  const more = bonuses[bonuses.length - 1] < cap ? `… hasta +${cap}` : "";
  return [{ title, value: `+${step} a +${cap}`, note: `Crece con cada ${week}, desde la segunda: ${bonuses.map((b) => `+${b}`).join(", ")}${more}.` }];
}

export function ruleItems(r: SeasonRulesView, dates: Dates): RuleItem[] {
  const rules = scoringRulesOf(r);
  const examples = [30, 60, 120].filter((m) => m >= r.minDailyMinutes).map((m) => ({ m, extra: dayPoints(rules, m) - r.dayBasePoints }));
  const [first, ...others] = examples;
  const extra = first ? `: ${[`${formatDuration(first.m)} suman ${first.extra} más`, ...others.map((e) => `${formatDuration(e.m)}, ${e.extra}`)].join("; ")}` : "";
  return [
    { title: "Cada día que entrenás", value: `${r.dayBasePoints} pts`, note: r.timePointsFactor > 0 ? `Más un extra por el tiempo, que crece cada vez menos${extra}.` : "El tiempo no suma extra." },
    { title: `Semana cumplida (${plural(r.weeklyGoal, "día", "días")})`, value: `+${r.weeklyGoalBonus} pts`, note: ["Se cuenta en días, no en entrenamientos.", ...shortWeeks(r.weeklyGoal, dates)].join(" ") },
    ...streakItem("Bono de temporada: semanas cumplidas", r.streakBonusStep, r.streakBonusCap, "semana cumplida seguida"),
    ...streakItem("Bono de temporada: semanas activas", r.activeStreakBonusStep, r.activeStreakBonusCap, "semana seguida con al menos un día"),
  ];
}

export function dayTable(r: SeasonRulesView): { label: string; points: number }[] {
  const rules = scoringRulesOf(r);
  return [30, 45, 60, 120, 180].map((m) => ({ label: formatDuration(m), points: dayPoints(rules, m) }));
}

export function dayNote(r: SeasonRulesView): string {
  const rules = scoringRulesOf(r);
  const two = 2 * dayPoints(rules, 30);
  const one = dayPoints(rules, 180);
  const base = `Las actividades del mismo día se suman. Un día cuenta desde los ${r.minDailyMinutes} min y suma hasta ${formatDuration(r.maxDailyMinutes)}.`;
  return two > one ? `${base} Dos días de 30 min (${two}) valen más que uno de 3 h (${one}).` : base;
}

export function categoryRules(categories: SeasonSummary["categories"], allNames: string[]) {
  const counted = categories.filter((c) => c.weight > 0);
  const names = new Set(counted.map((c) => c.name));
  return {
    counted: counted.map((c) => ({ id: c.id, name: c.name, weight: c.weight === 1 ? null : `${formatWeight(c.weight)}: 1 h vale ${formatDuration(60 * c.weight)}` })),
    excluded: allNames.filter((n) => !names.has(n)),
    total: new Set([...allNames, ...names]).size,
  };
}

/** Los premios se nombran siempre (D3). `points: 0` es "de honor" y `null`, que no se muestran: lo escribe `AwardCard`. */
export function awardRules(awards: SeasonSummary["awards"]) {
  return awards.map((a) => {
    const info = SEASON_AWARD_INFO[a.awardType];
    return { awardType: a.awardType, name: info.name, description: info.shame ? info.description.split(".")[0] : info.description, points: info.shame ? 0 : a.bonusPoints };
  });
}

export const TIE_NOTE = "Si hay empate en puntos, van primero las semanas cumplidas y después los días entrenados. Si siguen iguales, comparten puesto.";
