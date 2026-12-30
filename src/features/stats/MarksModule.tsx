"use client";
import { useState } from "react";
import { Button, Card, cn, EmptyState, ListRow, Section, Sheet } from "@/src/components/ui";
import type { LocalDate } from "@/src/lib/time";
import { formatDecimal } from "./format";
import { improved, isSingle, markGain, MARKS_TITLE, marksTrend, type Mark, type MarkUnit } from "./marks";
import { MONTHS, shortDate } from "./weeks";
import "./stats.css";

const SHOWN = 3;
const MONTH_NAMES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const monthIndex = (d: LocalDate) => Number(d.slice(5, 7)) - 1;
const UNIT_NAMES: Record<MarkUnit, string> = { kg: "kilos", reps: "repeticiones", min: "minutos" };
const withUnit = (value: number, m: Mark) => `${formatDecimal(value)} ${m.unit === "reps" && value === 1 ? "rep" : m.unit}`;

function gain(m: Mark) {
  const n = markGain(m);
  return n > 0 ? `+${withUnit(n, m)}` : "igual";
}

/** Lo mejor de cada día que hiciste ese ejercicio. */
function Steps({ mark }: { mark: Mark }) {
  const max = Math.max(...mark.steps.map((s) => s.value));
  return (
    <ol className="stats-steps mt-5" aria-label={`Lo mejor de cada día, en ${UNIT_NAMES[mark.unit]}`}>
      {mark.steps.map((s, i) => {
        const sameMonth = i > 0 && monthIndex(mark.steps[i - 1].date) === monthIndex(s.date);
        return (
          <li key={s.date}>
            <b>{formatDecimal(s.value)}</b>
            <i aria-hidden style={{ height: `${(s.value / max) * 76}%` }} />
            <span className="text-fg-muted">
              <span className="sr-only">{shortDate(s.date)}</span>
              <span aria-hidden>{sameMonth ? "\u00a0" : MONTHS[monthIndex(s.date)]}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** "¿Estás más fuerte?": de cuánto a cuánto. `period`: las marcas son solo de las fechas elegidas; si no, de siempre. */
export function MarksModule({ marks, period = false }: { marks: Mark[]; period?: boolean }) {
  const [view, setView] = useState<"all" | Mark | null>(null);
  const [fromAll, setFromAll] = useState(false);
  const trend = marksTrend(marks);
  const repeated = marks.filter((m) => !isSingle(m));
  const singles = marks.filter(isSingle);
  // Las que subieron. Si ninguna subió, las que quedaron igual: "Te mantenés" necesita mostrar en qué.
  const up = improved(marks);
  const shown = (up.length ? up : repeated).slice(0, SHOWN);
  const one = view !== null && view !== "all" ? view : null;

  return (
    <Section
      title="¿Estás más fuerte?"
      // Con la letra al doble, "Ver todas" baja en vez de partir el título.
      className="[&>div:first-child]:flex-wrap"
      action={
        marks.length > shown.length ? (
          <Button
            variant="plain"
            size="sm"
            onClick={() => {
              setFromAll(true);
              setView("all");
            }}
          >
            Ver todas
          </Button>
        ) : null
      }
    >
      {trend === "none" ? (
        period ? (
          <p className="px-1 text-ui-sm text-fg-muted">En este período no repetiste ninguna actividad.</p>
        ) : (
          <EmptyState pose="lift" title="Todavía es pronto" description="Cuando repitas una actividad, acá ves cuánto cambiaste desde la primera vez." />
        )
      ) : (
        <Card tone="green" title={MARKS_TITLE[trend]}>
          <ul className="mt-2 grid gap-2">
            {shown.map((m) => (
              <li key={m.key}>
                <button
                  type="button"
                  onClick={() => {
                    setFromAll(false);
                    setView(m);
                  }}
                  className="flex min-h-15 w-full flex-wrap items-center gap-x-3 text-left"
                >
                  <span className="min-w-[min(8rem,100%)] flex-1">
                    <span className="line-clamp-2 text-ui-sm font-semibold break-words">{m.name}</span>
                    <span className="block text-ui-xs text-on-tone">
                      De {formatDecimal(m.from)} a {withUnit(m.to, m)}, desde {MONTH_NAMES[monthIndex(m.since)]}
                    </span>
                  </span>
                  <span className={markGain(m) > 0 ? "font-number text-ui-lg whitespace-nowrap text-primary" : "text-ui-md font-semibold text-on-tone"}>{gain(m)}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-ui-xs text-on-tone">Tus marcas no suman puntos.</p>
        </Card>
      )}
      <Sheet open={view !== null} onClose={() => setView(null)} title={one ? one.name : period ? "Tus marcas del período" : "Todas tus marcas"}>
        {one ? (
          <>
            <p className="text-ui-sm text-fg-muted">
              {period ? "Lo mejor del período" : "Tu mejor"}: <b className="text-fg">{withUnit(one.to, one)}</b>, el {shortDate(one.date)}
            </p>
            <Steps mark={one} />
            {fromAll ? (
              <Button variant="secondary" fullWidth className="mt-5" onClick={() => setView("all")}>
                Ver todas tus marcas
              </Button>
            ) : null}
          </>
        ) : (
          <>
            {repeated.length ? (
              <ul>
                {repeated.map((m) => (
                  <ListRow
                    key={m.key}
                    className="px-0"
                    title={m.name}
                    detail={markGain(m) > 0 ? `De ${formatDecimal(m.from)} a ${withUnit(m.to, m)} · ${shortDate(m.date)}` : `Igual desde ${MONTH_NAMES[monthIndex(m.since)]}`}
                    trailing={<span className="font-number text-ui-sm">{withUnit(m.to, m)}</span>}
                    onClick={() => setView(m)}
                  />
                ))}
              </ul>
            ) : null}
            {singles.length ? (
              <>
                <h3 className={cn("text-ui-sm font-semibold text-fg-muted", repeated.length > 0 && "mt-4")}>Hechas un solo día</h3>
                <ul>
                  {singles.map((m) => (
                    <ListRow key={m.key} className="px-0" title={m.name} detail={`${withUnit(m.to, m)} · ${shortDate(m.date)}`} />
                  ))}
                </ul>
              </>
            ) : null}
          </>
        )}
      </Sheet>
    </Section>
  );
}
