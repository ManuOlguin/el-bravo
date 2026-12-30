import { AwardCard } from "@/src/components/game";
import { Card } from "@/src/components/ui";
import { SEASON_AWARD_TYPES } from "@/src/server/scoring/awards";
import { getAwardLeaders } from "@/src/server/seasons/award-leaders";
import { leaderText } from "./award-leader";
import type { BoardRow } from "./board";
import { awardRules } from "./rules-text";
import type { SeasonSummary } from "./types";

/** Los premios de la temporada en juego, con lo que quien administra eligió mostrar. `people`: quienes compiten. */
export async function AwardsAtStake({ season, people }: { season: SeasonSummary; people: BoardRow[] }) {
  const leaders = await getAwardLeaders(season.id);
  const awards = awardRules(season.awards).sort((a, b) => SEASON_AWARD_TYPES.indexOf(a.awardType) - SEASON_AWARD_TYPES.indexOf(b.awardType));
  return (
    <Card as="section" tone="blue" title="Qué se juega" className="game-season-low">
      <ul className="mt-2.5 grid grid-cols-1 gap-3">
        {awards.map((a) => {
          const leader = leaders.find((l) => l.awardType === a.awardType);
          return <AwardCard key={a.awardType} award={a} leader={leader && leaderText(leader, people)} />;
        })}
      </ul>
    </Card>
  );
}
