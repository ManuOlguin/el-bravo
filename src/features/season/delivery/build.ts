/** Lo que se muestra en la entrega, armado en el servidor con los resultados ya publicados. Puro. */
import type { PodiumEntry } from "@/src/components/game";
import { joinNames } from "@/src/components/game/reactions";
import type { Who } from "@/src/components/ui/who";
import { plural } from "@/src/lib/plural";
import { formatAwardValue } from "../award-format";
import { ordinal } from "../board";
import { formatHours } from "../format";
import type { SeasonPageData } from "../results-data";
import { podiumEntries } from "../results-view";
import { awardRules } from "../rules-text";
import { winnersOf } from "../winners";

export type DeliveryAward = { name: string; description: string; faces: Who[]; names: string; value: string | null; reward: string; honor: boolean };
export type DeliveryData = {
  group: { id: string; name: string };
  season: { id: string; name: string };
  facts: { value: string; label: string }[];
  awards: DeliveryAward[];
  podium: PodiumEntry[];
  /** `null`: nadie sumó puntos. */
  winner: { faces: Who[]; names: string; line: string; points: string } | null;
  /** `null`: no compitió. */
  me: { who: Who; rank: number; lines: string[]; share: string } | null;
};

const NUMBER = new Intl.NumberFormat("es-AR");

/** Vos primero. Una cuenta eliminada no tiene nombre de pila. */
const youFirst = (people: Who[]) => [...people].sort((a, b) => Number(!!b.you) - Number(!!a.you));
const names = (people: Who[]) => {
  const text = joinNames(people.map((w) => (w.you ? "vos" : w.initials ? w.name.split(" ")[0] : w.name)));
  return text.charAt(0).toLocaleUpperCase("es-AR") + text.slice(1);
};

function rewardOf(points: number, winners: number): string {
  if (!winners) return "";
  if (!points) return "De honor, sin puntos";
  return `+${plural(points, "punto", "puntos")}${winners > 1 ? " cada uno" : ""}`;
}

export function deliveryOf({ group, season, board, awards, stats }: SeasonPageData): DeliveryData {
  const rows = board?.rows ?? [];
  const weeks = rows[0]?.weeks.length ?? 0;
  const winners = winnersOf(rows);
  const won = youFirst(winners.map((w) => w.who));
  const me = rows.find((r) => r.who.you);
  const met = me?.stats?.weeksGoalMet ?? 0;
  const facts: [number | string, string, string][] = stats
    ? [
        [weeks, "semana", "semanas"],
        [stats.participants, "persona", "personas"],
        [stats.activities, "entrenamiento", "entrenamientos"],
        [formatHours(stats.minutes), "hora", "horas"],
      ]
    : [];
  return {
    group: { id: group.id, name: group.name },
    season: { id: season.id, name: season.name },
    facts: facts.map(([n, one, many]) => ({ value: typeof n === "number" ? NUMBER.format(n) : n, label: String(n) === "1" ? one : many })),
    awards: awards.map((a) => {
      const [{ name, description, points }] = awardRules([a]);
      const people = youFirst(a.winners.map((w) => w.who));
      return {
        name,
        description,
        faces: people,
        names: people.length ? names(people) : "Sin ganador",
        value: a.winners.length ? formatAwardValue(a.awardType, a.winners[0].value) : null,
        reward: rewardOf(points ?? 0, people.length),
        honor: !points,
      };
    }),
    podium: podiumEntries({ rows } as NonNullable<typeof board>),
    winner: won.length
      ? { faces: won, names: names(won), line: `${won.length > 1 ? "ganaron" : won[0].you ? "ganaste" : "ganó"} ${season.name}`, points: plural(winners[0].points, "punto", "puntos") }
      : null,
    me:
      me && me.rank !== null && me.points !== null
        ? {
            who: me.who,
            rank: me.rank,
            lines: [
              `${ordinal(me.rank)}, con ${plural(me.points, "punto", "puntos")}`,
              met === weeks && weeks > 1 ? `Cumpliste las ${weeks} semanas` : `Cumpliste ${met} de ${plural(weeks, "semana", "semanas")}`,
              `${plural(me.totalDays ?? 0, "día", "días")} · mejor racha, ${me.stats?.bestStreak ?? 0}`,
            ],
            share: `Terminé ${ordinal(me.rank)} en ${season.name}, con ${plural(me.points, "punto", "puntos")}.`,
          }
        : null,
  };
}
