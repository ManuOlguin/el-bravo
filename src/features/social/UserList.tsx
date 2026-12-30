import { PersonRow } from "@/src/components/game";
import { Card, EmptyState } from "@/src/components/ui";
import { firstName } from "@/src/features/profile/labels";
import { hasProfile, personName, toWho } from "@/src/lib/person";
import { FollowButton } from "./FollowButton";

export type UserListItem = {
  id: string;
  name: string | null;
  photoUrl: string | null;
  relation: { isFollowing: boolean; followsMe: boolean } | null; // null = es el viewer
};

/** Lista de personas con link al perfil y botón de seguir (seguidores, seguidos, sugerencias, búsqueda). */
export function UserList({ users, emptyTitle }: { users: UserListItem[]; emptyTitle: string }) {
  if (users.length === 0) return <EmptyState pose="search" title={emptyTitle} />;
  return (
    <Card>
      {/* Con letra grande el botón baja de renglón en vez de aplastar el nombre. */}
      <ul className="grid grid-cols-1 gap-2 [&>li]:flex-wrap [&>li]:justify-end [&>li>:first-child]:min-w-[min(7rem,100%)]">
        {users.map((u) => (
          <PersonRow
            key={u.id}
            who={toWho(u, u.relation ? undefined : u.id)}
            href={hasProfile(u) ? `/u/${u.id}` : undefined}
            action={
              u.relation ? (
                <FollowButton userId={u.id} userName={firstName(personName(u))} isFollowing={u.relation.isFollowing} followsMe={u.relation.followsMe} size="sm" inList />
              ) : null
            }
          />
        ))}
      </ul>
    </Card>
  );
}
