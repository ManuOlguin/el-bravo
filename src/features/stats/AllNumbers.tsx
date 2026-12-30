import Link from "next/link";
import { Card, Section } from "@/src/components/ui";
import type { Daypart, UserStats } from "@/src/server/stats";
import { Bars, Facts } from "./Bars";
import type { StatsExtras } from "./data";
import { formatDecimal, formatHours, formatInt } from "./format";
import { consistency, shortDate, weeksWithHistory } from "./weeks";

const DAYS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];
const DAYPART: Record<Daypart, string> = { morning: "Mañana", afternoon: "Tarde", night: "Noche", late: "Madrugada" };
const MAX_DATES = 3;

const time = (minutes: number) => (minutes ? formatHours(minutes) : "nada");

function doubleDaysText(days: string[], phrase: string): string {
  if (!days.length) return `Ningún día ${phrase}.`;
  const dates = days.slice(0, MAX_DATES).map(shortDate).join(", ");
  return `${days.length === 1 ? "Un día" : `${days.length} días`}: ${dates}${days.length > MAX_DATES ? " y más" : ""}.`;
}

/**
 * Lo que no cambia una decisión de hoy. Todo es del período (`phrase`), salvo la mejor racha. Los totales están en "¿Cuánto entrenás?".
 * `cut`: el período corta alguna semana; el objetivo igual se cuenta con esas semanas enteras.
 */
export function AllNumbers({ stats, extras, phrase, cut }: { stats: UserStats; extras: StatsExtras; phrase: string; cut: boolean }) {
  const weeks = weeksWithHistory(stats);
  const workouts = weeks.reduce((n, w) => n + w.workouts, 0);
  const goal = consistency(stats.goalProgress);
  const top = Math.max(0, ...stats.byWeekdayInRange.map((d) => d.minutes));
  const strongest = DAYS[stats.byWeekdayInRange.findIndex((d) => d.minutes === top)];

  return (
    <div id="numbers" className="scroll-mt-20">
      <Section title="Todos tus números">
        {/* El selector quedó lejos, arriba: acá se repite de qué período son. */}
        <p className="-mt-1 mb-3 px-1 text-ui-sm text-fg-muted first-letter:uppercase">{phrase}</p>
        <div className="grid grid-cols-1 gap-3">
          <Card title="Promedios">
            <Facts
              items={[
                { label: "por semana", value: formatDecimal(weeks.length ? workouts / weeks.length : 0) },
                { label: "cada entrenamiento", value: formatHours(workouts ? extras.minutes / workouts : 0) },
              ]}
            />
            {extras.longest ? (
              <Link href={`/workout/${extras.longest.id}`} className="mt-1.5 flex min-h-11 flex-wrap items-center justify-between gap-x-3">
                <span className="text-ui-sm text-on-tone">Tu sesión más larga, el {shortDate(extras.longest.date)}</span>
                <span className="font-number text-ui-md underline underline-offset-4">{formatHours(extras.longest.minutes)}</span>
              </Link>
            ) : null}
          </Card>

          <Card title="Tu objetivo" tone="orange">
            <Facts
              items={[
                { label: "de tus días", value: `${goal.percent}\u00a0%` },
                { label: "días hechos", value: `${goal.done} de ${goal.expected}` },
                { label: "semanas cumplidas", value: goal.weeks ? `${goal.met} de ${goal.weeks}` : "0" },
                { label: "días de más", value: formatInt(goal.extra) },
                { label: "mejor racha de siempre", value: `${stats.bestStreakWeeks} sem.` },
              ]}
            />
            {cut ? <p className="mt-2 text-ui-xs text-on-tone">Cuenta semanas enteras.</p> : null}
          </Card>

          {top > 0 ? (
            <Card title="¿Qué día entrenás más?">
              <p className="mt-1 text-ui-xs text-on-tone">
                Tu día más fuerte: <b className="text-fg">{strongest.toLowerCase()}</b>.
              </p>
              <Bars
                label="Tiempo por día de la semana"
                rows={stats.byWeekdayInRange.map((d, i) => ({ key: DAYS[i], name: DAYS[i], value: d.minutes, display: time(d.minutes) }))}
              />
            </Card>
          ) : null}

          <Card title="¿A qué hora?">
            <Bars label="Tiempo por horario" rows={stats.byDaypart.map((d) => ({ key: d.key, name: DAYPART[d.key], value: d.minutes, display: time(d.minutes) }))} />
          </Card>

          <Card title="Dos veces en un día">
            <p className="mt-1.5 text-ui-sm text-on-tone">{doubleDaysText(extras.doubleDays, phrase)}</p>
          </Card>
        </div>
      </Section>
    </div>
  );
}
