import type { Metadata } from "next";
import { FriendsFeed } from "@/src/features/home/FriendsFeed";
import { FirstSteps, NoRoutines } from "@/src/features/home/HomeEmptyState";
import { HomeFooter } from "@/src/features/home/HomeFooter";
import { PublishedNotice } from "@/src/features/home/PublishedNotice";
import { getFriendsTrainedToday, getHomeRoutines, getHomeSeasons } from "@/src/features/home/queries";
import { pickQuote } from "@/src/features/home/quotes";
import { RoutinesSection } from "@/src/features/home/RoutinesSection";
import { SeasonsSection } from "@/src/features/home/SeasonsSection";
import { weekView } from "@/src/features/home/week";
import { WeekSection } from "@/src/features/home/WeekSection";
import { WhatDidYouDo } from "@/src/features/home/WhatDidYouDo";
import { PushPromptCard } from "@/src/features/notifications/PushPromptCard";
import { getPointsGained } from "@/src/features/workout/server/points";
import { listActivityCategoriesForUser } from "@/src/features/workout/server/queries";
import { localDateOf } from "@/src/lib/time";
import { requirePageUser } from "@/src/server/auth/dal";
import { isPushEnabled } from "@/src/server/notifications/push";
import { getFriendsFeed } from "@/src/server/social/feed";
import { followingIds } from "@/src/server/social/follows";
import { getUserStats } from "@/src/server/stats";

export const metadata: Metadata = { title: "Inicio" };

/** Una frase distinta en cada visita (la página es dinámica: se elige en cada request). */
const randomQuote = () => pickQuote(Math.random());

export default async function HomePage() {
  const user = await requirePageUser();
  const now = new Date();
  const tz = user.timezone;
  const today = localDateOf(now, tz);

  const followingList = followingIds(user.id); // una sola vez para las tres
  const [stats, routines, seasons, friendsToday, feed, following] = await Promise.all([
    getUserStats(user.id, { now }),
    getHomeRoutines(user.id, { now, tz }),
    getHomeSeasons(user.id, { now }),
    getFriendsTrainedToday(user.id, { now, tz, following: followingList }),
    getFriendsFeed(user.id, { limit: 3, following: followingList }),
    followingList,
  ]);
  const [pointsToday, categories] = await Promise.all([
    // Lo que subió el total hoy, con la semana y los bonos: el número del festejo, no solo el del entrenamiento.
    getPointsGained(routines.workoutsToday.map((w) => w.activityId), user.id, seasons.live[0]?.seasonId),
    routines.all.length === 0 ? listActivityCategoriesForUser(user.id) : [],
  ]);

  const week = weekView({
    days: stats.thisWeek.days,
    done: stats.thisWeek.done,
    today,
    goal: stats.thisWeek.goal,
    streak: stats.currentStreakWeeks,
    activeWeeks: stats.activeWeeksStreak,
    totalWorkouts: stats.totals.workouts,
    pointsToday,
  });

  const isNew = stats.totals.workouts === 0;

  return (
    <div className="mx-auto -mt-3 grid max-w-screen-sm grid-cols-1 gap-2.5">
      <h1 className="sr-only">Inicio</h1>
      <PublishedNotice seasons={seasons.published} />

      {/* Los pasos van arriba de las rutinas, no en su lugar: sin ese bloque no hay cómo llegar a Rutinas. */}
      {isNew ? <FirstSteps groupName={seasons.firstGroup?.name ?? null} hasRoutine={routines.all.length > 0} /> : null}
      {routines.all.length > 0 ? (
        <RoutinesSection all={routines.all} top={routines.top} workoutsToday={routines.workoutsToday} friendsToday={friendsToday} today={today} />
      ) : !isNew && categories[0] && !categories[0].usesExercises ? (
        <WhatDidYouDo categories={categories.slice(0, 2)} />
      ) : (
        <NoRoutines />
      )}

      <PushPromptCard vapidPublicKey={isPushEnabled() ? (process.env.VAPID_PUBLIC_KEY ?? null) : null} />
      <WeekSection week={week} />
      <SeasonsSection seasons={seasons} />
      <FriendsFeed feed={feed} followingCount={following.length} viewer={{ id: user.id, name: user.name }} viewerTz={tz} />
      <HomeFooter quote={randomQuote()} />
    </div>
  );
}
