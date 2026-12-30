import { Flame } from "@/src/components/game";
import { Card } from "@/src/components/ui";
import type { UserStats } from "@/src/server/stats";
import { goalDays, isBestStreak } from "./headline";
import { consistency, weekTotal, type GoalWeek } from "./weeks";
import { WeekSquares } from "./WeekSquares";
import "./stats.css";

type Props = {
  /** De siempre, hasta la semana en curso. */
  all: Pick<UserStats, "goalProgress" | "currentStreakWeeks" | "bestStreakWeeks">;
  /** El de esta semana. */
  goal: number;
  /** Las semanas del período, y cuántas abarca. */
  weeks: GoalWeek[];
  count: number;
  /** El período terminó antes de esta semana: la racha de hoy no habla de esas semanas, y en su lugar va cuántas se cumplieron. */
  past?: boolean;
};

/** "¿Venís cumpliendo?": la racha (o la semana en curso) y las semanas del período. */
export function ConsistencyModule({ all, goal, weeks, count, past = false }: Props) {
  const streak = past ? 0 : all.currentStreakWeeks;
  const last = all.goalProgress[all.goalProgress.length - 1];
  const period = consistency(weeks);
  const [n, of] = past ? [period.met, period.weeks] : [last?.current ? weekTotal(last) : 0, goal];
  const unit = past ? (of === 1 ? "semana cumplida" : "semanas cumplidas") : goal === 1 ? "día esta semana" : "días esta semana";
  const lineGoal = past ? weeks[weeks.length - 1]?.goal : goal;

  return (
    <Card as="section" tone="orange" label="Tu constancia">
      <div className="flex items-start justify-between gap-3">
        <p className="stats-hero min-w-0 font-number">
          {streak > 0 ? (
            streak
          ) : (
            <>
              {n}
              {of > 0 ? <span className="ml-2.5 text-ui-lg tracking-normal text-fg">de {of}</span> : null}
            </>
          )}
        </p>
        {past ? null : (
          <span className="text-on-tone">
            <Flame size={60} off={streak === 0} />
          </span>
        )}
      </div>
      <p className="font-title text-ui-lg break-words">{streak > 0 ? (streak === 1 ? "semana seguida" : "semanas seguidas") : unit}</p>
      {isBestStreak(streak, all.bestStreakWeeks) ? <p className="mt-0.5 text-ui-sm text-on-tone">Es tu mejor racha.</p> : null}

      {lineGoal ? (
        <p className="stats-key mt-4 mb-2 text-ui-xs font-semibold text-on-tone">
          <i aria-hidden="true" />
          tu objetivo: {goalDays(lineGoal)}
        </p>
      ) : null}
      <WeekSquares weeks={weeks} count={count} />
    </Card>
  );
}
