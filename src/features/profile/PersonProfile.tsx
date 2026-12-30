import { RoutineRow, WeekTicks } from "@/src/components/game";
import { Card, EmptyState, Icon, ListRow, Section } from "@/src/components/ui";
import { BadgesModule } from "@/src/features/badges";
import { FollowButton } from "@/src/features/social/FollowButton";
import { formatInt } from "@/src/features/stats/format";
import { SportCover } from "@/src/features/stats/SportCover";
import { shortDate } from "@/src/features/stats/weeks";
import { personName, toWho } from "@/src/lib/person";
import { formatDuration, localDateOf } from "@/src/lib/time";
import type { UserBadgeView } from "@/src/server/badges/types";
import type { RoutineSummary } from "@/src/server/routines/service";
import type { ProfileStats } from "@/src/server/stats";
import type { PublicProfile } from "@/src/server/social/profile";
import { AwardsWon } from "./AwardsWon";
import type { AwardWon, MutualFollowers, SeasonTogether } from "./data";
import { GroupLinks } from "./GroupLinks";
import { count, firstName, gapLine, monthYear, mutualLine, relationLine } from "./labels";
import { ProfileHead } from "./ProfileHead";

function GapCard({ season }: { season: SeasonTogether }) {
  const gap = gapLine(season.viewer.points, season.subject.points);
  const { rank, points } = season.subject;
  return (
    <Card tone="blue" href={`/group/${season.groupId}`}>
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          {gap ? <h2 className="font-title text-ui-md break-words">{gap}</h2> : null}
          <p className={gap ? "text-ui-sm text-on-tone" : "font-title text-ui-md"}>
            {season.seasonName}
            {gap && rank !== null && points !== null ? ` · va ${rank}.º con ${formatInt(points)}` : null}
          </p>
        </div>
        <Icon name="chevron-right" size={20} className="shrink-0 text-on-tone" />
      </div>
    </Card>
  );
}

/** El perfil de otra persona: quién es, cómo viene, cuánto te lleva y qué comparte. */
export function PersonProfile({
  profile,
  stats,
  badges,
  routines,
  mutual,
  seasons,
  awards,
  groupSizes,
  sports,
  tz,
}: {
  profile: PublicProfile;
  stats: ProfileStats;
  /** Solo las que ganó, y cuántas hay. */
  badges: { badges: UserBadgeView[]; total: number };
  routines: RoutineSummary[];
  mutual: MutualFollowers;
  seasons: SeasonTogether[];
  awards: AwardWon[];
  groupSizes: Map<string, number>;
  /** La actividad de cada entrenamiento reciente, para su dibujo. */
  sports: Map<string, string>;
  tz: string;
}) {
  const { user, counts, relation, recentActivities } = profile;
  const who = toWho(user);
  const { goal } = stats.thisWeek;
  const done = Math.min(stats.thisWeek.done, goal);

  return (
    <div className="grid grid-cols-1 gap-3">
      <ProfileHead
        who={who}
        userId={user.id}
        bio={user.bio}
        since={`En El Bravo desde ${monthYear(user.createdAt, tz)}`}
        relation={relationLine(relation)}
        mutual={mutualLine({ count: mutual.count, names: mutual.top.map((u) => personName(u)) })}
        counts={counts}
        stats={stats}
        nameAs="p"
      >
        <FollowButton userId={user.id} userName={firstName(who.name)} isFollowing={relation.isFollowing} followsMe={relation.followsMe} fullWidth />
      </ProfileHead>

      {counts.workouts > 0 ? (
        <Card as="section" title="Su semana" right={<b className="text-ui-sm text-on-tone">{`${done} de ${count(goal, "día", "días")}`}</b>}>
          <div className="mt-1">
            <WeekTicks days={done} of={goal} />
          </div>
        </Card>
      ) : null}

      {seasons.map((s) => (
        <GapCard key={`${s.groupId}-${s.seasonName}`} season={s} />
      ))}

      <BadgesModule badges={badges.badges} total={badges.total} own={false} tz={tz} allHref={`/u/${user.id}/badges`} />

      <AwardsWon awards={awards} />

      <GroupLinks title={profile.sharedGroups.length === 1 ? "Grupo en común" : "Grupos en común"} groups={profile.sharedGroups.map((g) => ({ ...g, members: groupSizes.get(g.id) ?? 0 }))} />

      {routines.length ? (
        <Section title="Rutinas que comparte">
          <ul className="grid gap-3">
            {routines.map((r) => (
              <RoutineRow
                key={r.id}
                routine={{ id: r.id, name: r.name, muscles: r.muscles }}
                detail={`${count(r.exerciseCount, "ejercicio", "ejercicios")} · ${count(r.setCount, "serie", "series")}`}
                href={`/routines/${r.id}`}
              />
            ))}
          </ul>
        </Section>
      ) : null}

      {recentActivities.length ? (
        <Card as="section" title="Últimos entrenamientos">
          <ul className="mt-1.5 grid">
            {recentActivities.map((a) => (
              <ListRow
                key={a.id}
                className="px-0"
                leading={
                  a.photoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- miniaturas externas (R2)
                    <img src={a.photoUrl} alt="" loading="lazy" className="size-12 rounded-2xl bg-surface-3 object-cover" />
                  ) : (
                    <SportCover slug={sports.get(a.id) ?? ""} />
                  )
                }
                title={a.categoryName}
                detail={`${shortDate(localDateOf(a.startedAt, tz))} · ${formatDuration(a.durationMinutes)}`}
              />
            ))}
          </ul>
        </Card>
      ) : (
        <EmptyState tone="green" pose="lift" as="h2" title="Últimos entrenamientos" description="Todavía no hay entrenamientos." />
      )}
    </div>
  );
}
