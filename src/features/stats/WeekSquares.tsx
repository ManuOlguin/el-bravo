import type { CSSProperties } from "react";
import { goalDays } from "./headline";
import { dayHeight, goalPath, MONTHS, monthName, monthOf, weekColumns, type GoalWeek, type WeekColumn } from "./weeks";
import "./stats.css";

const READING: Record<WeekColumn["state"], string> = { met: "cumplida", partial: "sin cumplir", none: "sin cumplir", current: "en curso", skipped: "no cuenta", future: "" };
const MAX = 12;
const FEW = 6;
const dayOfMonth = (date: string) => Number(date.slice(8));

/** La semana del registro sin cumplir va con lo neutro de las demás: sus días como los de la semana en curso, y sin días, como una que no llegó. */
function Column({ week }: { week: WeekColumn }) {
  if (week.days === 0 && week.missing === 0) return <span className="stats-flat" data-state={week.state === "future" || week.state === "skipped" ? "future" : "none"} />;
  return (
    <>
      {Array.from({ length: week.days }, (_, i) => (
        <i key={i} className="stats-day" data-state={week.state === "skipped" ? "current" : week.state} />
      ))}
      {Array.from({ length: week.missing }, (_, i) => (
        <i key={`missing-${i}`} className="stats-day" data-state="missing" />
      ))}
    </>
  );
}

function Chart({ columns }: { columns: WeekColumn[] }) {
  const max = Math.max(...columns.map((c) => Math.max(c.goal, c.days)));
  const day = dayHeight(max);
  const top = max + 0.7;
  const now = columns.findLast((c) => c.state !== "future");
  // Con pocas semanas la columna no se estira: un día sigue pareciendo un día.
  const style = { "--weeks": columns.length, "--day": `${day}px`, maxWidth: columns.length * 72 } as CSSProperties;
  return (
    <div style={style}>
      <div className="stats-chart" style={{ height: day * top }}>
        {columns.map((c) => (
          <span key={c.weekKey} className="stats-column">
            <Column week={c} />
          </span>
        ))}
        <svg className="stats-goal" viewBox={`0 0 ${columns.length} ${top}`} preserveAspectRatio="none">
          <path d={goalPath(columns, top)} />
        </svg>
      </div>
      <div className="stats-axis mt-1.5 text-on-tone">
        {columns.map((c) =>
          c.state === "future" ? (
            <span key={c.weekKey} />
          ) : (
            <span key={c.weekKey} className="stats-date" data-now={c === now || undefined}>
              {dayOfMonth(c.weekKey)}
            </span>
          )
        )}
      </div>
      <div className="stats-axis mt-0.5 text-on-tone">
        {columns.map((c, i) => {
          const starts = i === 0 || monthOf(columns[i - 1].weekKey) !== monthOf(c.weekKey);
          // Si la columna de al lado ya es otro mes, los dos nombres se pisan: queda el segundo.
          const crowded = i === 0 && columns[1] !== undefined && columns[1].state !== "future" && monthOf(columns[1].weekKey) !== monthOf(c.weekKey);
          return (
            <span key={c.weekKey} className="stats-month">
              {c.state !== "future" && starts && !crowded ? MONTHS[monthOf(c.weekKey)] : ""}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Las semanas del período, hasta 12, y un cuadradito por día que entrenaste. La fecha va abajo, como eje: es el lunes de cada una. */
export function WeekSquares({ weeks, count = MAX }: { weeks: GoalWeek[]; count?: number }) {
  if (weeks.length === 0) return null;
  const columns = weekColumns(weeks, Math.min(MAX, count));
  // Con más de 12 el dibujo no es todo el período: se dice.
  const note = (shown: number) => (weeks.length > MAX ? <p className="mt-2 text-ui-xs text-on-tone">Las últimas {shown} semanas.</p> : null);
  return (
    <>
      <div className="stats-fit" aria-hidden="true">
        <div data-weeks="many">
          <Chart columns={columns} />
          {note(MAX)}
        </div>
        <div data-weeks="few">
          <Chart columns={weekColumns(weeks, Math.min(FEW, count))} />
          {note(FEW)}
        </div>
      </div>
      <ul className="sr-only" aria-label="Tus últimas semanas">
        {columns
          .filter((c) => c.state !== "future")
          .map((c) => (
            <li key={c.weekKey}>
              {`Semana del ${dayOfMonth(c.weekKey)} de ${monthName(c.weekKey)}: ${goalDays(c.days)} ${c.days === 1 ? "entrenado" : "entrenados"}, objetivo ${goalDays(c.goal)}, ${READING[c.state]}.`}
            </li>
          ))}
      </ul>
    </>
  );
}
