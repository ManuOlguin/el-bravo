import { Card } from "@/src/components/ui";
import { formatVolume } from "../format";

/** Los tres números de un entrenamiento propio. Sin cara ni link: es tuyo y ya estás en él. */
export function WorkoutNumbers({ exercises, sets, volumeKg, duration, weekMet }: { exercises: number; sets: number; volumeKg: number; /** "48 min": lo único que hay para contar si no tuvo ejercicios. */ duration: string; /** Con este cumpliste tu semana, y ninguna tarjeta de más abajo lo dice. */ weekMet: boolean }) {
  const items =
    exercises === 0
      ? [{ value: duration, label: "de entrenamiento" }]
      : [
          { value: String(exercises), label: exercises === 1 ? "ejercicio" : "ejercicios" },
          { value: String(sets), label: sets === 1 ? "serie" : "series" },
          // `formatVolume` da "1.240 kg": acá el número va arriba y la unidad abajo.
          ...(volumeKg > 0 ? [{ value: formatVolume(volumeKg).replace(/\s*kg$/, ""), label: "kg" }] : []),
        ];
  return (
    <Card as="section" label="Lo que hiciste">
      <dl className={items.length === 3 ? "grid grid-cols-3 gap-2 text-center" : items.length === 2 ? "grid grid-cols-2 gap-2 text-center" : "text-center"}>
        {items.map((i) => (
          <div key={i.label} className="flex flex-col-reverse">
            <dt className="text-ui-xs text-fg-muted">{i.label}</dt>
            <dd className="font-number text-ui-lg tabular-nums">{i.value}</dd>
          </div>
        ))}
      </dl>
      {weekMet ? <p className="mt-2 text-center text-ui-sm font-semibold text-orange">Cumpliste tu semana</p> : null}
    </Card>
  );
}

