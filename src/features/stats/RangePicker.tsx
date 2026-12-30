"use client";
import { useRouter } from "next/navigation";
import { useOptimistic, useState, useTransition } from "react";
import { Button, Field, Input, Segmented, Sheet } from "@/src/components/ui";
import { closeSheetThen } from "@/src/lib/nav/back";
import type { LocalDate } from "@/src/lib/time";
import type { DateRange, StatsRange } from "@/src/server/stats";
import { pickRange, rangeLabel, rangeParam } from "./range";

const FIXED = ["4w", "12w", "all", "this-year"] as const;
type Option = (typeof FIXED)[number] | "dates";

/** El período de Stats. Va en la dirección: lo lee la página en el servidor. `days`: los que se ven ahora, para empezar a elegir desde ahí. */
export function RangePicker({ value, days, today, path }: { value: StatsRange; days: DateRange; today: LocalDate; path: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [shown, setShown] = useOptimistic(value);
  const [picking, setPicking] = useState(false);

  const choose = (range: StatsRange) =>
    startTransition(() => {
      setShown(range);
      // El resto de la dirección queda: ahí están el día y el mes elegidos en el calendario.
      const params = new URLSearchParams(window.location.search);
      params.set("range", rangeParam(range));
      router.replace(`${path}?${params}`, { scroll: false });
    });

  return (
    <div aria-busy={pending || undefined}>
      <Segmented<Option>
        label="Período"
        // Los tres de siempre en un renglón, y abajo el año y las fechas: el 40 % no entra al lado de los tres. Con la letra grande, bajan los que haga falta.
        className="max-w-[27rem] [&>button]:grow [&>button]:px-2 [&>button:nth-child(4)]:basis-2/5 [&>button:nth-child(5)]:basis-1/2 [&>button:nth-child(5)]:max-w-full [&>button:nth-child(5)]:whitespace-normal"
        options={[
          ...FIXED.map((id) => ({ id, label: rangeLabel(id, today) })),
          { id: "dates", label: typeof shown === "object" ? rangeLabel(shown, today) : "Entre dos fechas" },
        ]}
        value={typeof shown === "object" ? "dates" : shown}
        onChange={(id) => (id === "dates" ? setPicking(true) : choose(id))}
      />
      <Sheet open={picking} onClose={() => setPicking(false)} title="Entre dos fechas">
        {/* Se monta al abrir: siempre arranca en lo que se está viendo. */}
        {picking ? <DatesForm days={days} today={today} onPick={(range) => closeSheetThen(() => choose(range))} /> : null}
      </Sheet>
    </div>
  );
}

function DatesForm({ days, today, onPick }: { days: DateRange; today: LocalDate; onPick(range: DateRange): void }) {
  const [from, setFrom] = useState(days.from);
  const [to, setTo] = useState(days.to > today ? today : days.to);
  const [errors, setErrors] = useState<{ from?: string; to?: string }>({});
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const picked = pickRange(from, to, today);
        setErrors(picked.errors ?? {});
        if (picked.range) onPick(picked.range);
      }}
    >
      {/* Si no entran las dos, la segunda baja: el navegador escribe la fecha entera. */}
      <div className="flex flex-wrap gap-3">
        <Field label="Desde" htmlFor="stats-from" error={errors.from} className="min-w-[min(100%,9.5rem)] flex-1">
          <Input type="date" className="min-w-0 px-3" value={from} max={today} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Hasta" htmlFor="stats-to" error={errors.to} className="min-w-[min(100%,9.5rem)] flex-1">
          <Input type="date" className="min-w-0 px-3" value={to} max={today} onChange={(e) => setTo(e.target.value)} />
        </Field>
      </div>
      <Button type="submit" size="lg" fullWidth className="mt-5">
        Ver estas fechas
      </Button>
    </form>
  );
}
