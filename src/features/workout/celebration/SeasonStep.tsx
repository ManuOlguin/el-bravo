import { StandingRow, Track } from "@/src/components/game";
import { climbed, placeTitle, type CelebrationStep } from "../celebration";
import { MaskedPlaceStep } from "./MaskedPlaceStep";
import { chaseText } from "./season-text";
import { Rise, StepFrame } from "./StepFrame";

/** Tu lugar en cada temporada: vos y tus vecinos, y el cara a cara con quien tenés cerca. */
export function SeasonStep({ step }: { step: Extract<CelebrationStep, { kind: "season" }> }) {
  const lead = step.seasons.find((s) => climbed(s.effect)) ?? step.seasons[0];
  const { place } = lead.standings;
  const up = climbed(lead.effect);
  const many = step.seasons.length > 1;
  return (
    <StepFrame
      title={place ? placeTitle(place) : up ? `¡Subiste al ${lead.effect.rankAfter}.º!` : `Vas ${lead.effect.rankAfter}.º`}
      detail={`${lead.effect.groupName} · ${lead.effect.seasonName}`}
      party={!!place?.passed}
    >
      {step.seasons.map(({ effect: e, standings: s }, i) => {
        const withDuel = s.rivals.length > 0;
        const text = chaseText(s, { withDuel });
        return (
          <Rise key={e.seasonId} i={i + 2} as="section" aria-label={`${s.place ? "Tu lugar" : "La tabla"}${many ? ` de ${e.seasonName}` : ""}`} className="tone-blue rounded-card p-3 text-left">
            {many && (
              <p className="mb-2 px-1 text-ui-sm break-words">
                <b>{e.seasonName}</b> <span className="text-on-tone">{e.groupName}</span>
              </p>
            )}
            {s.place && <MaskedPlaceStep place={s.place} effect={e} goal={s.weeklyGoal} />}
            {s.rows.length > 0 && (
              <ol className="grid grid-cols-1 gap-1.5">
                {s.rows.map((r) => (
                  <StandingRow key={r.userId} row={r} weeklyGoal={s.weeklyGoal} change={r.userId === s.meId && climbed(e) ? e.rankBefore! - e.rankAfter : undefined} />
                ))}
              </ol>
            )}
            {withDuel && <Track me={e.totalAfter} before={e.totalBefore} rivals={s.rivals} />}
            {text && <p className="mt-1.5 text-center text-ui-sm text-on-tone">{text}</p>}
          </Rise>
        );
      })}
    </StepFrame>
  );
}
