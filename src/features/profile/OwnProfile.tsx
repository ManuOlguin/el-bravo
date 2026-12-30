import { RoutineTile } from "@/src/components/game";
import { Card, EmptyState, Icon, LinkButton, Section } from "@/src/components/ui";
import { BadgesModule } from "@/src/features/badges";
import { LiveStartGuard } from "@/src/features/routines/LiveStartGuard";
import { toWho } from "@/src/lib/person";
import type { UserBadgeView } from "@/src/server/badges/types";
import type { RoutineListItem } from "@/src/server/routines/service";
import type { PublicProfile } from "@/src/server/social/profile";
import type { ProfileStats } from "@/src/server/stats";
import { AwardsWon } from "./AwardsWon";
import type { AwardWon, SeasonTogether } from "./data";
import { GroupLinks } from "./GroupLinks";
import { count, firstName, monthYear } from "./labels";
import { ProfileHead } from "./ProfileHead";
import { SeasonCard } from "./SeasonCard";

const MAX_ROUTINES = 4;

/** Con comas: la ficha baja de renglón ahí. Corto, porque el texto comparte el lugar con el dibujo. */
const routineDetail = (r: RoutineListItem) =>
  [count(r.exerciseCount, "ejercicio", "ejercicios"), r.visibility === "public" ? "pública" : "privada", r.copiedFromUserName ? `de ${firstName(r.copiedFromUserName)}` : null]
    .filter(Boolean)
    .join(", ");

/** Tu perfil: quién sos y tus cuatro números de siempre, lo que ganaste, tu temporada y tus rutinas. El detalle de los números vive en Stats. */
export function OwnProfile({
  profile,
  badges,
  routines,
  stats,
  seasons,
  awards,
  groupSizes,
  tz,
}: {
  profile: PublicProfile;
  badges: UserBadgeView[];
  routines: RoutineListItem[];
  stats: ProfileStats;
  seasons: SeasonTogether[];
  awards: AwardWon[];
  groupSizes: Map<string, number>;
  tz: string;
}) {
  const { user, counts } = profile;
  const inSeason = new Set(seasons.map((s) => s.groupId));
  const others = profile.sharedGroups.filter((g) => !inSeason.has(g.id)).map((g) => ({ ...g, members: groupSizes.get(g.id) ?? 0 }));

  return (
    <div className="grid grid-cols-1 gap-3">
      <ProfileHead who={toWho(user, user.id)} userId={user.id} bio={user.bio} since={`Desde ${monthYear(user.createdAt, tz)}`} counts={counts} stats={stats}>
        <LinkButton href="/settings/profile" variant="secondary" icon="pencil" fullWidth>
          {user.photoUrl && user.bio ? "Editar perfil" : "Completar perfil"}
        </LinkButton>
      </ProfileHead>

      <BadgesModule badges={badges} total={badges.length} own tz={tz} allHref="/profile/badges" />

      {seasons.map((s) => (
        <SeasonCard key={`${s.groupId}-${s.seasonName}`} season={s} />
      ))}

      {routines.length ? (
        <Section
          title="Tus rutinas"
          className="[&>div:first-child]:flex-wrap"
          action={
            <LinkButton href="/routines" variant="plain" size="sm">
              Ver todas
            </LinkButton>
          }
        >
          <LiveStartGuard>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(8.5rem,100%),1fr))] gap-3">
              {routines.slice(0, MAX_ROUTINES).map((r) => (
                <RoutineTile
                  key={r.id}
                  routine={{ id: r.id, name: r.name, muscles: r.muscles }}
                  detail={routineDetail(r)}
                  href={`/routines/${r.id}`}
                  startHref={`/routines/${r.id}/live`}
                />
              ))}
            </div>
          </LiveStartGuard>
        </Section>
      ) : (
        <EmptyState
          tone="green"
          pose="lift"
          as="h2"
          title="Tus rutinas"
          description="Todavía no tenés ninguna. Armá una y elegí si la ven los demás."
          action={
            <LinkButton href="/routines/new" variant="secondary" fullWidth>
              Crear una rutina
            </LinkButton>
          }
        />
      )}

      <AwardsWon awards={awards} />

      {counts.workouts > 0 ? (
        <Card href="/stats#history">
          <span className="flex min-h-7 items-center gap-3">
            <span className="min-w-0 flex-1 font-title text-ui-md break-words">{counts.workouts === 1 ? "Tu entrenamiento" : `Tus ${counts.workouts} entrenamientos`}</span>
            <Icon name="chevron-right" size={20} className="shrink-0 text-on-tone" />
          </span>
        </Card>
      ) : null}

      <GroupLinks title={seasons.length ? "Tus otros grupos" : "Tus grupos"} groups={others} />
    </div>
  );
}
