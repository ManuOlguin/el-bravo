import { joinNames } from "@/src/components/game/reactions";
import type { AwardLeader } from "@/src/server/seasons/award-leaders";
import { formatAwardValue } from "./award-format";

type Person = { userId: string; shortName: string; who: { you?: boolean } };

/** "Va Nacho, con 17 días". `people`: quienes compiten. Sin nadie para nombrar, nada. */
export function leaderText({ awardType, value, userIds }: AwardLeader, people: Person[]): string | undefined {
  const leaders = people.filter((p) => userIds.includes(p.userId)).sort((a, b) => Number(!!b.who.you) - Number(!!a.who.you));
  if (!leaders.length) return undefined;
  const names = leaders.map((p) => (p.who.you ? "vos" : p.shortName));
  const shown = names.length > 3 ? [...names.slice(0, 2), `${names.length - 2} más`] : names;
  const verb = names.length > 1 ? "Van" : leaders[0].who.you ? "Vas" : "Va";
  return `${verb} ${joinNames(shown)}, con ${formatAwardValue(awardType, value)}`;
}
