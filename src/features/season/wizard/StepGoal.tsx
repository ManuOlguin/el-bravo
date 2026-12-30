import { Field, NumberInput } from "@/src/components/ui";
import { PointsModeField } from "../PointsModeField";
import type { StepProps } from "./types";

export function StepGoal({ state, errors, onChange, season }: StepProps) {
  return (
    <>
      <Field label="Objetivo semanal" htmlFor="season-goal" hint="Días por semana." error={errors.weeklyGoal}>
        <NumberInput stepper="Objetivo" value={state.weeklyGoal} onChange={(weeklyGoal) => onChange({ ...state, weeklyGoal })} min={1} max={7} suffix="días" />
      </Field>
      <Field label="Mínimo por día" htmlFor="season-min" hint="Para que el día cuente." error={errors.minDailyMinutes}>
        <NumberInput stepper="Mínimo" value={state.minDailyMinutes} onChange={(minDailyMinutes) => onChange({ ...state, minDailyMinutes })} min={5} max={180} step={5} suffix="min" />
      </Field>
      <PointsModeField
        value={state.pointsVisibility}
        locked={!!season && season.status !== "upcoming"}
        onChange={(pointsVisibility) => onChange({ ...state, pointsVisibility, showAwardLeaders: pointsVisibility === "all" && state.showAwardLeaders })}
      />
    </>
  );
}
