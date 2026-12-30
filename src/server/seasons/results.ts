import "server-only";
import { prisma } from "@/src/lib/db";
import { personName } from "@/src/lib/person";
import { addDays, dbDateToLocalDate, localDateOf, weekKeysBetween } from "@/src/lib/time";
import { formatAwardValue } from "@/src/features/season/award-format";
import { countedEntries, countedEntrySelect } from "@/src/features/season/counted-entries";
import { formatHours, WEEKDAY_NAMES } from "@/src/features/season/format";
import { groupCells, openingFacts, seasonStats, type SeasonStats } from "@/src/features/season/group-stats";
import { SEASON_AWARD_INFO, SEASON_AWARD_TYPES, isSeasonAwardType, type SeasonAwardType } from "@/src/server/scoring/awards";
import type { StandingRow } from "@/src/server/scoring/types";
import { getInactiveStandings, getSeasonStandings } from "@/src/server/scoring/queries";
import { getAwardRankings, type AwardPlace } from "./award-rankings";

export type ResultsDocument = {
  group: string;
  season: string;
  /** "2 de noviembre al 29 de noviembre de 2026" */
  dates: string;
  /** `runnersUp`: segundo y tercer puesto. Con empates puede faltar alguno, o haber varias personas en uno. */
  awards: { name: string; detail: string; winners: string[]; value: string; points: number; runnersUp: { rank: number; names: string[]; value: string }[] }[];
  podium: { rank: number; name: string; points: number }[];
  table: { rank: number; name: string; points: number }[];
  out: { name: string; label: "Se fue" | "Descalificado"; points: number | null }[];
  /** La temporada en números: con lo que abre la entrega y los números del grupo. */
  numbers: { label: string; value: string; hint?: string }[];
  people: { name: string; days: string; workouts: string; hours: string; weeks: string; streak: string }[];
};

type Results = {
  group: { name: string; createdOn: string };
  season: { name: string; start: string; end: string; weeks: number; weeklyGoal: number };
  awards: { type: SeasonAwardType; points: number; ranking: AwardPlace[] }[];
  table: StandingRow[];
  out: StandingRow[];
  stats: SeasonStats | null;
};

const nameOf = (r: StandingRow) => personName({ id: r.userId, name: r.name, deletedAt: r.deletedAt });
const byName = (a: string, b: string) => a.localeCompare(b, "es");
const NUMBER = new Intl.NumberFormat("es-AR");

/** Todo lo que se entrega. Quien la llama ya comprobó que es admin; antes de entregarlo tiene que pasar por `registerPdfDownload`. */
async function loadResults(seasonId: string): Promise<Results> {
  const [s, table, out, entries] = await Promise.all([
    prisma.season.findUniqueOrThrow({
      where: { id: seasonId },
      select: {
        name: true,
        startDate: true,
        endDate: true,
        weeklyGoal: true,
        finalizedAt: true,
        group: { select: { name: true, createdAt: true, timezone: true } },
        awards: { select: { id: true, awardType: true, bonusPoints: true, winners: { orderBy: { userId: "asc" }, select: { userId: true, value: true } } } },
      },
    }),
    getSeasonStandings(seasonId),
    getInactiveStandings(seasonId),
    prisma.scoreEntry.findMany({ where: { seasonId, kind: "workout" }, select: countedEntrySelect }),
  ]);
  const rankings = await getAwardRankings(seasonId, s.finalizedAt ?? new Date(), s.awards, table);
  const [start, end] = [dbDateToLocalDate(s.startDate), dbDateToLocalDate(s.endDate)];
  return {
    group: { name: s.group.name, createdOn: localDateOf(s.group.createdAt, s.group.timezone) },
    season: { name: s.name, start, end, weeks: weekKeysBetween(start, end).length, weeklyGoal: s.weeklyGoal },
    awards: s.awards
      .flatMap((a) =>
        isSeasonAwardType(a.awardType)
          ? [{ type: a.awardType, points: SEASON_AWARD_INFO[a.awardType].shame ? 0 : a.bonusPoints, ranking: rankings.get(a.id) ?? [] }]
          : []
      )
      .sort((a, b) => SEASON_AWARD_TYPES.indexOf(a.type) - SEASON_AWARD_TYPES.indexOf(b.type)),
    table,
    out,
    stats: seasonStats(table.map((r) => ({ userId: r.userId, days: r.daysTrained, activities: r.activities, minutes: r.minutes })), countedEntries(entries)),
  };
}

const longDate = (d: string, year = true) =>
  new Intl.DateTimeFormat("es-AR", { timeZone: "UTC", day: "numeric", month: "long", ...(year ? { year: "numeric" } : {}) }).format(new Date(`${d}T12:00:00Z`));

/** Lo que se imprime. */
export async function getResultsDocument(seasonId: string): Promise<ResultsDocument> {
  const { group, season, awards, table: rows, out, stats } = await loadResults(seasonId);
  const names = new Map([...rows, ...out].map((r) => [r.userId, nameOf(r)]));
  const table = rows.map((r) => ({ rank: r.rank, name: nameOf(r), points: r.points }));
  return {
    group: group.name,
    season: season.name,
    dates: `${longDate(season.start, season.start.slice(0, 4) !== season.end.slice(0, 4))} al ${longDate(season.end)}`,
    awards: awards.map(({ type, points, ranking }) => {
      const at = (place: number) => ranking.filter((r) => r.place === place);
      const named = (list: AwardPlace[]) => list.map((r) => names.get(r.userId) ?? personName({ id: r.userId, name: null })).sort(byName);
      const winners = ranking.filter((r) => r.value === ranking[0].value);
      return {
        name: SEASON_AWARD_INFO[type].name,
        detail: SEASON_AWARD_INFO[type].description,
        winners: named(winners),
        value: winners.length ? formatAwardValue(type, winners[0].value) : "",
        points,
        runnersUp: [2, 3].flatMap((rank) => {
          const tied = at(rank);
          return tied.length ? [{ rank, names: named(tied), value: formatAwardValue(type, tied[0].value) }] : [];
        }),
      };
    }),
    podium: table.filter((r) => r.rank <= 3),
    table,
    out: out.map((r) =>
      r.state === "disqualified"
        ? { name: nameOf(r), label: "Descalificado" as const, points: null }
        : { name: nameOf(r), label: "Se fue" as const, points: r.points }
    ),
    numbers: stats
      ? [
          ...openingFacts(season.weeks, stats),
          // Entrenamientos y horas ya están entre los primeros.
          ...groupCells(stats).flatMap(({ key, label, value, hint }) => (key === "workouts" || key === "hours" ? [] : [{ label, value, hint }])),
        ]
      : [],
    people: rows.map((r) => ({
      name: nameOf(r),
      days: NUMBER.format(r.daysTrained),
      workouts: NUMBER.format(r.activities),
      hours: formatHours(r.minutes),
      weeks: `${r.weeksGoalMet} de ${season.weeks}`,
      streak: NUMBER.format(r.bestStreak),
    })),
  };
}

/** Para nombrar a cada uno sin su id: si dos se llaman igual, el segundo es "Ana (2)". */
function uniqueNames(rows: StandingRow[]): Map<string, string> {
  const used = new Set<string>();
  return new Map(
    rows.map((r) => {
      const name = nameOf(r);
      let unique = name;
      for (let n = 2; used.has(unique); n++) unique = `${name} (${n})`;
      used.add(unique);
      return [r.userId, unique];
    })
  );
}

/** Los mismos resultados para una máquina: nombres y números, sin ids ni emails. */
export async function getResultsExport(seasonId: string) {
  const { group, season, awards, table, out, stats } = await loadResults(seasonId);
  const names = uniqueNames([...table, ...out]);
  const name = (userId: string) => names.get(userId) ?? personName({ id: userId, name: null });
  const won = (userId: string) => awards.filter((a) => a.ranking.some((r) => r.userId === userId && r.value === a.ranking[0].value)).map((a) => SEASON_AWARD_INFO[a.type].name);
  return {
    descripcion: "Resultados finales de una temporada de entrenamiento en grupo de El Bravo, para armar la entrega de premios.",
    comoLeerlo: [
      "Las personas se nombran igual en todas las secciones.",
      "Con empate, las personas comparten puesto y el siguiente se saltea.",
      "En un premio, puesto null es que quedó en cero.",
      "Los puntos de la tabla final ya incluyen los de los premios.",
    ],
    grupo: { nombre: group.name, creadoEl: group.createdOn },
    temporada: { nombre: season.name, empieza: season.start, termina: season.end, semanas: season.weeks, objetivoDiasPorSemana: season.weeklyGoal },
    // Con cero puntos comparten el puesto, pero no ganó nadie.
    ganadores: table.filter((r) => r.rank === 1 && r.points > 0).map((r) => ({ nombre: name(r.userId), puntos: r.points })),
    tablaFinal: table.map((r) => ({ puesto: r.rank, nombre: name(r.userId), puntos: r.points })),
    premios: awards.map(({ type, points, ranking }) => {
      const info = SEASON_AWARD_INFO[type];
      const first = ranking.filter((r) => r.value === ranking[0].value);
      return {
        nombre: info.name,
        descripcion: info.description,
        unidad: info.unit === "min" ? "minutos" : info.unit,
        puntosPorGanarlo: points,
        ganadores: first.map((r) => name(r.userId)).sort(byName),
        ranking: ranking.map((r) => ({ puesto: r.place, nombre: name(r.userId), valor: r.value, texto: formatAwardValue(type, r.value) })),
      };
    }),
    datosDivertidos: stats && {
      semanas: season.weeks,
      personas: stats.participants,
      entrenamientos: stats.activities,
      minutosEntrenados: stats.minutes,
      // Las mismas horas que dice la entrega.
      horasEntrenadas: Number(formatHours(stats.minutes).replaceAll(".", "").replace(",", ".")),
      diasEntrenados: stats.daysTrained,
      actividadMasPopular: stats.topCategory && { nombre: stats.topCategory.name, entrenamientos: stats.topCategory.count },
      diaMasActivo: stats.topWeekday && { dia: WEEKDAY_NAMES[stats.topWeekday.index], diasEntrenados: stats.topWeekday.days },
      mejorSemana: stats.bestWeek && { desde: stats.bestWeek.weekKey, hasta: addDays(stats.bestWeek.weekKey, 6), diasEntrenados: stats.bestWeek.days },
    },
    totalesPorPersona: table.map((r) => ({
      nombre: name(r.userId),
      diasEntrenados: r.daysTrained,
      entrenamientos: r.activities,
      minutosEntrenados: r.minutes,
      semanasCumplidas: r.weeksGoalMet,
      mejorRachaDeSemanas: r.bestStreak,
      premiosGanados: won(r.userId),
    })),
    fueraDeLaTabla: out.map((r) => ({
      nombre: name(r.userId),
      motivo: r.state === "disqualified" ? "Descalificado" : "Se fue",
      puntos: r.state === "disqualified" ? null : r.points,
    })),
  };
}
export type ResultsExport = Awaited<ReturnType<typeof getResultsExport>>;

/**
 * Se llama con el archivo ya armado: gasta el link y deja registrado quién abrió los resultados, todo junto.
 * `false` si el link ya se usó: entonces el archivo no se entrega.
 */
export async function registerPdfDownload({ seasonId, userId, nonce }: { seasonId: string; userId: string; nonce: string }, now: Date = new Date()): Promise<boolean> {
  return prisma.$transaction(async (tx) => {
    const { count } = await tx.season.updateMany({ where: { id: seasonId, resultsPdfNonce: nonce, finalizedAt: { not: null } }, data: { resultsPdfNonce: null } });
    if (!count) return false;
    await tx.season.updateMany({ where: { id: seasonId, resultsPublishedAt: null, resultsOpenedAt: null }, data: { resultsOpenedAt: now, resultsOpenedById: userId } });
    await tx.season.updateMany({ where: { id: seasonId, resultsPublishedAt: null }, data: { resultsDelivery: "in_person" } });
    return true;
  });
}
