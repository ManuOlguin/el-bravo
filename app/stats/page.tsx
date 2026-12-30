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
import { statsRange } from "@/src/features/stats/range";
import { RangePicker } from "@/src/features/stats/RangePicker";
import { TimeModule } from "@/src/features/stats/TimeModule";
import { WorkoutHistory } from "@/src/features/stats/WorkoutHistory";
import { weeksSinceMet, weeksWithHistory } from "@/src/features/stats/weeks";
import "@/src/features/stats/stats.css";

export const metadata: Metadata = { title: "Stats" };

export default async function StatsPage({ searchParams }: { searchParams: Promise<{ range?: string; dia?: string | string[]; mes?: string | string[] }> }) {
  const user = await requirePageUser();
  const { range: raw, dia, mes } = await searchParams;
  const range = statsRange(raw);
  // La constancia es de siempre: no depende del período.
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
          pose="lift"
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

  const extras = await getStatsExtras(user.id, { tz: user.timezone, start: stats.range.start });
  const weeks = weeksWithHistory(stats);
  const today = localDateOf(new Date(), user.timezone);
  const picked = pickedFrom({ dia, mes }, extras.trainedDays, today);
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

      <Section title="¿Venís cumpliendo?">
        <ConsistencyModule
          weeks={all.goalProgress}
          streak={all.currentStreakWeeks}
          best={all.bestStreakWeeks}
          goal={all.thisWeek.goal}
        />
      </Section>

      {/* Desde acá para abajo manda el período. */}
      <div className="mt-2">
        <RangePicker value={range} path="/stats" />
      </div>

      <Section title="¿Cuánto entrenás?">
        <TimeModule
          weeks={weeks}
          goalWeeks={all.goalProgress}
          workouts={weeks.reduce((n, w) => n + w.workouts, 0)}
          minutes={extras.minutes}
          volumeKg={extras.volumeKg}
          sets={extras.sets}
          range={range}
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
          <MuscleGroups data={stats.muscleMinutes} range={range} />
        </div>
      </Section>

      <MarksModule marks={extras.marks} />

      <AllNumbers stats={stats} extras={extras} range={range} />

      <WorkoutHistory
        initial={{ month, items: await getWorkoutsOfMonth(user.id, month, user.timezone) }}
        tz={user.timezone}
        weeks={all.goalProgress}
        today={today}
        total={all.totals.workouts}
        trainedDays={extras.trainedDays}
      />
    </div>
  );
}
