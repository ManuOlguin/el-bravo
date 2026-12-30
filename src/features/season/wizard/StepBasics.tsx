import { Field, Input, Textarea } from "@/src/components/ui";
import type { StepProps } from "./types";

export function StepBasics({ state, errors, onChange, season }: StepProps) {
  const started = !!season && season.status !== "upcoming";
  return (
    <>
      <Field label="Nombre" htmlFor="season-name" error={errors.name}>
        <Input value={state.name} onChange={(e) => onChange({ ...state, name: e.target.value })} maxLength={80} placeholder="Temporada de verano" autoComplete="off" />
      </Field>
      <Field label="Descripción" htmlFor="season-description" hint="Opcional: qué se juegan, reglas de la casa…" error={errors.description}>
        <Textarea value={state.description} onChange={(e) => onChange({ ...state, description: e.target.value })} maxLength={2000} rows={2} />
      </Field>
      {/* Si no entran las dos, la segunda baja: el navegador escribe la fecha entera. */}
      <div className="flex flex-wrap gap-3">
        <Field label="Empieza" htmlFor="season-start" error={errors.startDate} className="min-w-[min(100%,9.5rem)] flex-1">
          <Input type="date" className="min-w-0 px-3" value={state.startDate} disabled={started} onChange={(e) => onChange({ ...state, startDate: e.target.value })} />
        </Field>
        <Field label="Termina" htmlFor="season-end" error={errors.endDate} className="min-w-[min(100%,9.5rem)] flex-1">
          <Input type="date" className="min-w-0 px-3" value={state.endDate} min={state.startDate} onChange={(e) => onChange({ ...state, endDate: e.target.value })} />
        </Field>
      </div>
      {started ? (
        <p className="text-ui-xs text-on-tone">Ya empezó: la fecha de inicio no se puede cambiar.{season.status === "active" ? " Adelantar el final pide confirmación." : ""}</p>
      ) : null}
    </>
  );
}
