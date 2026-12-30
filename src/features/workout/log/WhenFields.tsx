"use client";
import { DateInput, DurationInput, Field, Input } from "@/src/components/ui";
import { addDays } from "@/src/lib/time";

/** Qué día, cuánto duró y a qué hora empezó. La hora se calcula sola hasta que alguien la toca. */
export function WhenFields({
  localDate,
  localTime,
  durationMinutes,
  timeTouched,
  today,
  errors,
  onDate,
  onTime,
  onDuration,
}: {
  localDate: string;
  localTime: string;
  durationMinutes: number | null;
  timeTouched: boolean;
  today: string;
  errors: Record<string, string[]>;
  onDate(date: string): void;
  onTime(time: string): void;
  onDuration(minutes: number | null): void;
}) {
  const calculated = !timeTouched && durationMinutes !== null && localDate === today;
  return (
    <div className="mt-3 grid grid-cols-1 gap-4.5">
      <DateInput label="Fecha" today={today} yesterday={addDays(today, -1)} value={localDate} onChange={onDate} error={errors.localDate?.[0]} />
      <Field label="Duración en minutos" htmlFor="w-duration" error={errors.durationMinutes?.[0]}>
        <DurationInput value={durationMinutes} onChange={(v) => onDuration(v === null ? null : Math.round(v))} max={1440} />
      </Field>
      <Field label="Hora de inicio" htmlFor="w-time" error={errors.localTime?.[0]} hint={calculated ? "Calculada con la duración." : undefined}>
        <Input type="time" value={localTime} onChange={(e) => onTime(e.target.value)} />
      </Field>
    </div>
  );
}
