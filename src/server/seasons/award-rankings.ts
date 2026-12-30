/**
 * El ranking entero de cada premio de una temporada cerrada, para el PDF y el archivo de datos. No decide nada: los ganadores son los
 * que guardó el cierre, y los de atrás salen de preguntarle a la misma regla (`computeAwardWinners`) quién ganaría sin los de adelante.
 */
import { prisma } from "@/src/lib/db";
import { computeAwardWinners, isSeasonAwardType, needsAwardContext, type AwardContext, type SeasonAwardType } from "@/src/server/scoring/awards";
import { computeSeasonScores } from "@/src/server/scoring/compute";
import { loadAwardContext, loadSeasonInput, TX_OPTS, type Tx } from "@/src/server/scoring/recompute";
import type { ScoringActivity, SeasonRules, SeasonScores, StandingRow } from "@/src/server/scoring/types";

/** `place` es `null` para quien quedó en cero. */
export type AwardPlace = { userId: string; value: number; place: number | null };
type Value = { userId: string; value: number };
type Input = { scores: SeasonScores; activities: ScoringActivity[]; rules: SeasonRules; ctx?: AwardContext };

/** Los demás, del mejor al peor. Estos dos premios no se pueden repartir de a uno: la regla solo dice quién gana. */
function behind(type: SeasonAwardType, winners: Value[], { scores, activities, rules, ctx }: Input): Value[] {
  const won = new Set(winners.map((w) => w.userId));
  let left = scores.totals.filter((t) => !won.has(t.userId));
  if (type === "ghost") return left.map((t) => ({ userId: t.userId, value: t.daysTrained })).sort((a, b) => a.value - b.value);
  if (type === "perfect_attendance") return left.map((t) => ({ userId: t.userId, value: t.weeksGoalMet })).sort((a, b) => b.value - a.value);
  const out: Value[] = [];
  while (left.length) {
    const next = computeAwardWinners(type, { ...scores, totals: left }, activities, rules, ctx);
    if (!next.length) break;
    out.push(...next);
    const taken = new Set(next.map((w) => w.userId));
    left = left.filter((t) => !taken.has(t.userId));
  }
  return [...out, ...left.map((t) => ({ userId: t.userId, value: 0 }))];
}

export function rankAward(type: SeasonAwardType, winners: Value[], input: Input): AwardPlace[] {
  if (!winners.length) return [];
  const best = winners[0].value;
  // Un entrenamiento se puede editar después del cierre: quien hoy tendría tanto o más que el ganador ya no se puede comparar con él.
  const rest = behind(type, winners, input).filter((v) => (type === "ghost" ? v.value > best : v.value < best));
  const all = [...winners, ...rest];
  return all.map((v) => ({ ...v, place: v.value > 0 || type === "ghost" ? all.findIndex((x) => x.value === v.value) + 1 : null }));
}

/** La base como estaba al cerrar: sin lo que se cargó después (las reacciones y las fotos siguen llegando). */
const asOf = (at: Date) =>
  prisma.$extends({
    query: {
      activity: { findMany: ({ args, query }) => query({ ...args, where: { AND: [args.where ?? {}, { createdAt: { lte: at } }] } }) },
      activityMedia: { groupBy: ({ args, query }) => query({ ...args, where: { AND: [args.where ?? {}, { uploadedAt: { lte: at } }] } }) },
      reaction: { findMany: ({ args, query }) => query({ ...args, where: { AND: [args.where ?? {}, { createdAt: { lte: at } }] } }) },
    },
  });

/**
 * Por id de premio. `standings`: quienes compiten, con los totales congelados al cerrar. Mandan sobre lo que darían los
 * entrenamientos de hoy, que ya no están si la persona borró su cuenta.
 */
export async function getAwardRankings(
  seasonId: string,
  finalizedAt: Date,
  awards: { id: string; awardType: string; winners: Value[] }[],
  standings: StandingRow[]
): Promise<Map<string, AwardPlace[]>> {
  const won = awards.flatMap((a) => (isSeasonAwardType(a.awardType) && a.winners.length ? [{ ...a, awardType: a.awardType }] : []));
  if (!won.length) return new Map();
  return asOf(finalizedAt).$transaction(async (extended) => {
    const tx = extended as unknown as Tx;
    const { rules, activities } = await loadSeasonInput(tx, seasonId);
    const ids = standings.map((s) => s.userId);
    const computed = computeSeasonScores(rules, ids, activities, finalizedAt);
    const frozen = new Map(standings.map((s) => [s.userId, s]));
    const totals = computed.totals.map((t) => {
      const { daysTrained, activities: workouts, minutes, weeksGoalMet, currentStreak, bestStreak } = frozen.get(t.userId)!;
      return { ...t, daysTrained, activities: workouts, minutes, weeksGoalMet, currentStreak, bestStreak };
    });
    const ctx = won.some((a) => needsAwardContext(a.awardType)) ? await loadAwardContext(tx, activities, new Set(ids)) : undefined;
    return new Map(won.map((a) => [a.id, rankAward(a.awardType, a.winners, { scores: { ...computed, totals }, activities, rules, ctx })]));
  }, TX_OPTS);
}
