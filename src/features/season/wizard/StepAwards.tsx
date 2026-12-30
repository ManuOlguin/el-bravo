import { Field, InlineNotice, NumberInput, Pill, Switch } from "@/src/components/ui";
import { SEASON_AWARD_INFO, type SeasonAwardType } from "@/src/server/scoring/awards";
import { AwardViewFields } from "../AwardViewFields";
import type { AwardDraft } from "../season-form-state";
import { CONSTANCY_AWARDS, OTHER_AWARDS } from "../wizard-steps";
import { Fold } from "./Fold";
import type { StepProps } from "./types";

export function StepAwards({ state, errors, onChange }: StepProps) {
  const set = (t: SeasonAwardType, patch: Partial<AwardDraft>) => onChange({ ...state, awards: { ...state.awards, [t]: { ...state.awards[t], ...patch } } });
  const row = (t: SeasonAwardType) => {
    const info = SEASON_AWARD_INFO[t];
    const a = state.awards[t];
    return (
      <li key={t}>
        <Switch checked={a.enabled} onChange={(enabled) => set(t, { enabled })} label={
            info.effort && a.enabled && a.bonusPoints === 0 ? (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                {info.name} <Pill>De honor</Pill>
              </span>
            ) : (
              info.name
            )
          } description={info.shame ? "El que menos días entrenó. Sin puntos" : info.description} />
        {a.enabled && !info.shame ? (
          <Field label={`Puntos extra: ${info.name}`} htmlFor={`award-bonus-${t}`} error={errors[`award.${t}`]} className="mt-1 mb-2">
            <NumberInput stepper={`Puntos de ${info.name}`} value={a.bonusPoints} onChange={(bonusPoints) => set(t, { bonusPoints })} min={0} max={200} suffix="pts" />
          </Field>
        ) : null}
        {a.enabled && info.effort && a.bonusPoints ? <InlineNotice className="mb-2">Este premio mide esfuerzo (series o kilos). Con puntos, entra al ranking.</InlineNotice> : null}
      </li>
    );
  };
  return (
    <>
      <p className="text-ui-sm text-on-tone">Se calculan cuando termina. Si hay empate, ganan todos.</p>
      {errors.awards ? (
        <p role="alert" tabIndex={-1} className="text-ui-sm text-danger-text">
          {errors.awards}
        </p>
      ) : null}
      <AwardViewFields mode={state.pointsVisibility} value={state} onChange={({ showAwards, showAwardPoints, showAwardLeaders }) => onChange({ ...state, showAwards, showAwardPoints, showAwardLeaders })} />
      <div>
        <h3 className="text-ui-sm font-bold">De constancia</h3>
        <ul className="mt-1 grid grid-cols-1 gap-2">{CONSTANCY_AWARDS.map(row)}</ul>
      </div>
      <div>
        {OTHER_AWARDS.map((g) => {
          const chosen = g.types.filter((t) => state.awards[t].enabled).length;
          return (
            <Fold key={g.id} title={g.label} right={chosen ? `${chosen} de ${g.types.length}` : g.types.length}>
              <ul className="grid grid-cols-1 gap-2">{g.types.map(row)}</ul>
            </Fold>
          );
        })}
      </div>
    </>
  );
}
