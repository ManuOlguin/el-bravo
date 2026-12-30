import { Flame } from "@/src/components/game";
import { Card } from "@/src/components/ui";
import { goalDays, isBestStreak } from "./headline";
import { weekTotal, type GoalWeek } from "./weeks";
import { WeekSquares } from "./WeekSquares";
import "./stats.css";

/** "¿Venís cumpliendo?": la racha (o la semana en curso) y tus últimas semanas. Es de siempre: no mira el período. */
export function ConsistencyModule({
  weeks,
  streak,
  best,
  goal,
}: {
  weeks: GoalWeek[];
  /** Semanas seguidas cumplidas. */
  streak: number;
  best: number;
  /** El de esta semana. */
  goal: number;
}) {
  const last = weeks[weeks.length - 1];
  const thisWeek = last?.current ? weekTotal(last) : 0;

  return (
    <Card as="section" tone="orange" label="Tu constancia">
      <div className="flex items-start justify-between gap-3">
        <p className="stats-hero min-w-0 font-number">
          {streak > 0 ? (
            streak
          ) : (
            <>
              {thisWeek}
              <span className="ml-2.5 text-ui-lg tracking-normal text-fg">de {goal}</span>
            </>
          )}
        </p>
        <span className="text-on-tone">
          <Flame size={60} off={streak === 0} />
        </span>
      </div>
      <p className="font-title text-ui-lg break-words">
        {streak > 0 ? (streak === 1 ? "semana seguida" : "semanas seguidas") : goal === 1 ? "día esta semana" : "días esta semana"}
      </p>
      {isBestStreak(streak, best) ? <p className="mt-0.5 text-ui-sm text-on-tone">Es tu mejor racha.</p> : null}

      <p className="stats-key mt-4 mb-2 text-ui-xs font-semibold text-on-tone">
        <i aria-hidden="true" />
        tu objetivo: {goalDays(goal)}
      </p>
      <WeekSquares weeks={weeks} />
    </Card>
  );
}
