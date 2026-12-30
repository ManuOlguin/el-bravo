import { Button, Field, NumberInput } from "@/src/components/ui";
import { ADVANCED_RULE_KEYS, previewTable, RULE_FIELDS, type AdvancedRuleKey, type RulesDraft } from "../season-form-state";
import { DEFAULT_RULES } from "../types";
import { Fold } from "./Fold";
import type { StepProps } from "./types";

/** Se llaman igual que en "¿Cómo se suman?". */
const LABELS: Partial<Record<AdvancedRuleKey, string>> = {
  streakBonusStep: "Bono de temporada por semana cumplida",
  streakBonusCap: "Tope del bono por semanas cumplidas",
  activeStreakBonusStep: "Bono de temporada por semana activa",
  activeStreakBonusCap: "Tope del bono por semanas activas",
};
const labelOf = (k: AdvancedRuleKey) => LABELS[k] ?? RULE_FIELDS[k].label;

export function StepRules({ state, errors, onChange, season }: StepProps) {
  const changed = ADVANCED_RULE_KEYS.some((k) => state.rules[k] !== DEFAULT_RULES[k]);
  // Una vieja con todo a la vista se sigue publicando sola.
  const publishesAlone = season?.resultsReveal === "auto" && state.pointsVisibility === "all";
  return (
    <>
      <div>
        <p className="mb-2 text-ui-sm font-semibold">Tu día en puntos</p>
        <dl className="flex flex-wrap gap-2">
          {previewTable(state).map((p) => (
            <div key={p.label} className="min-w-16 flex-1 rounded-2xl bg-well py-2 text-center">
              <dt className="text-ui-xs text-fg-muted">{p.label}</dt>
              <dd className="font-number text-ui-md">{p.points}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div>
        <p className="text-ui-sm font-semibold">{changed ? "Reglas cambiadas" : "Reglas estándar de El Bravo"}</p>
        <dl className="mt-2 grid grid-cols-1 gap-1">
          {ADVANCED_RULE_KEYS.map((k) => (
            <div key={k} className="flex flex-wrap justify-between gap-x-3 text-ui-xs">
              <dt className="text-on-tone">{labelOf(k)}</dt>
              <dd className="ml-auto font-bold">
                {state.rules[k] ?? "—"} {RULE_FIELDS[k].suffix}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <Fold title="Reglas avanzadas">
        <div className="grid grid-cols-1 gap-3.5">
          {ADVANCED_RULE_KEYS.map((k) => {
            const f = RULE_FIELDS[k];
            return (
              <Field key={k} label={labelOf(k)} htmlFor={`rule-${k}`} hint={f.hint || undefined} error={errors[`rules.${k}`]}>
                <NumberInput stepper={labelOf(k)} value={state.rules[k]} onChange={(v) => onChange({ ...state, rules: { ...state.rules, [k]: v } })} min={f.min} max={f.max} suffix={f.suffix} />
              </Field>
            );
          })}
          {changed ? (
            <Button variant="plain" size="sm" onClick={() => onChange({ ...state, rules: Object.fromEntries(ADVANCED_RULE_KEYS.map((k) => [k, DEFAULT_RULES[k]])) as RulesDraft })}>
              Volver a las reglas estándar
            </Button>
          ) : null}
        </div>
      </Fold>
      {publishesAlone ? null : (
        <p className="text-ui-sm text-on-tone">
          Al terminar queda cerrada y no se publica sola: vos entregás los premios, en la app o en PDF, y ahí se ven los resultados. Si nadie los abre en 7 días, se publican solos.
        </p>
      )}
    </>
  );
}
