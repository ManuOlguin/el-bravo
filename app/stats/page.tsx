import type { Metadata } from "next";
import { EmptyState, LinkButton, Section } from "@/src/components/ui";
import { localDateOf } from "@/src/lib/time";
import { requirePageUser } from "@/src/server/auth/dal";
import { getUserStats } from "@/src/server/stats";
import { getWorkoutsOfMonth } from "@/src/server/stats/history";
import { LOG_WORKOUT_HREF } from "@/src/features/home/QuickStart";
import { ActivityTiles } from "@/src/features/stats/ActivityTiles";
import { AllNumbers } from "@/src/features/stats/AllNumbers";
import { monthKey, pickedFrom } from "@/src/features/stats/calendar";
import { ConsistencyModule } from "@/src/features/stats/ConsistencyModule";
import { getStatsExtras } from "@/src/features/stats/data";
import { statsHeadline } from "@/src/features/stats/headline";
import { marksTrend } from "@/src/features/stats/marks";
import { MarksModule } from "@/src/features/stats/MarksModule";
import { MuscleGroups } from "@/src/features/stats/MuscleGroups";
import { rangePhrase, statsRange } from "@/src/features/stats/range";
import { RangePicker } from "@/src/features/stats/RangePicker";
import { TimeModule } from "@/src/features/stats/TimeModule";
import { WorkoutHistory } from "@/src/features/stats/WorkoutHistory";
import { cutsWeeks, weeksSinceMet, weeksWithHistory } from "@/src/features/stats/weeks";
import "@/src/features/stats/stats.css";

export const metadata: Metadata = { title: "Stats" };

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ range?: string; dia?: string | string[]; mes?: string | string[] }> }) {
  const user = await requirePageUser();
  const { range: raw, dia, mes } = await searchParams;
  const today = localDateOf(new Date(), user.timezone);
  const range = statsRange(raw, today);
  // La racha y el título son de hoy: no dependen del período.
  const [all, ranged] = await Promise.all([
    getUserStats(user.id, { range: "all" }),
    range === "all" ? null : getUserStats(user.id, { range }),
  ]);
  const stats = ranged ?? all;

  if (all.totals.workouts === 0) {
    return (
      <div className="grid grid-cols-1 gap-3.5">
        <h1 className="stats-title px-1 font-title break-words">
          <span className="sr-only">Stats: </span>Todo por empezar
        </h1>
        <EmptyState
          tone="green"
          pose="chart"
          title="Todavía no hay nada"
          description="Con tu primer entrenamiento acá aparecen tu racha, tu tiempo y tus marcas."
          action={
            <LinkButton href={LOG_WORKOUT_HREF} size="lg" icon="plus">
              Registrar entrenamiento
            </LinkButton>
          }
        />
      </div>
    );
  }

  const extras = await getStatsExtras(user.id, { tz: user.timezone, start: stats.range.from, end: stats.range.to });
  const phrase = rangePhrase(range, today);
  // El año y las fechas mandan también en las marcas y en el historial. Con los períodos de semanas y "Todo", los dos son de siempre.
  const period = range === "this-year" || typeof range === "object" ? { from: stats.range.from, to: stats.range.to } : null;
  const trainedDays = period ? Object.fromEntries(Object.entries(extras.trainedDays).filter(([d]) => d >= period.from && d <= period.to)) : extras.trainedDays;
  const workouts = stats.weekly.reduce((n, w) => n + w.workouts, 0);
  const weeks = weeksWithHistory(stats);
  const picked = pickedFrom({ dia, mes }, trainedDays, period?.to ?? today);
  const month = picked.day ? monthKey(picked.day) : picked.month;
  const sinceMet = weeksSinceMet(all.goalProgress);
  const headline = statsHeadline({
    goal: all.thisWeek.goal,
    goalChanged: all.goalProgress.slice(-1 - Math.max(sinceMet, all.activeWeeksStreak)).some((w) => w.goal !== all.thisWeek.goal),
    weeks: all.goalProgress.length,
    streak: all.currentStreakWeeks,
    best: all.bestStreakWeeks,
    sinceMet,
    activeStreak: all.activeWeeksStreak,
    trend: marksTrend(extras.marks),
  });

  return (
    <div className="grid grid-cols-1 gap-3">
      <header className="px-1">
        <h1 className="stats-title font-title break-words">
          <span className="sr-only">Stats: </span>
          {headline.title}
        </h1>
        <p className="mt-1 text-ui-sm text-fg-muted">{headline.detail}</p>
      </header>

      {/* Desde acá para abajo manda el período. */}
      <div className="mt-2">
        <RangePicker value={range} days={typeof range === "object" ? range : stats.range} today={today} path="/stats" />
      </div>

      <Section title="¿Venís cumpliendo?">
        <ConsistencyModule all={all} goal={all.thisWeek.goal} weeks={stats.goalProgress} count={stats.range.weeks} past={stats.range.to < all.thisWeek.weekKey} />
      </Section>

      <Section title="¿Cuánto entrenás?">
        <TimeModule
          weeks={weeks}
          goalWeeks={all.goalProgress}
          workouts={workouts}
          minutes={extras.minutes}
          volumeKg={extras.volumeKg}
          sets={extras.sets}
          phrase={phrase}
          period={stats.range}
          today={today}
          current={all.thisWeek.weekKey}
        />
      </Section>

      <Section title="¿Qué entrenás?">
        <div className="grid grid-cols-1 gap-4">
          {stats.byCategory.length ? (
            <ActivityTiles categories={stats.byCategory} details={extras.activities} />
          ) : (
            <p className="px-1 text-ui-sm text-fg-muted">Nada en este período.</p>
          )}
          <MuscleGroups data={stats.muscleMinutes} phrase={phrase} />
        </div>
      </Section>

      <MarksModule marks={period ? extras.periodMarks : extras.marks} period={period !== null} />

      <AllNumbers stats={stats} extras={extras} phrase={phrase} cut={cutsWeeks(stats.range, today)} />

      <WorkoutHistory
        // Otro período es otro historial. Los de semanas comparten el mismo, y ahí lo elegido no se mueve.
        key={period ? `${period.from}..${period.to}` : "all"}
        period={period}
        initial={{ month, items: await getWorkoutsOfMonth(user.id, month, user.timezone) }}
        tz={user.timezone}
        weeks={period ? stats.goalProgress : all.goalProgress}
        today={today}
        total={period ? workouts : all.totals.workouts}
        trainedDays={trainedDays}
      />
    </div>
  );
}
