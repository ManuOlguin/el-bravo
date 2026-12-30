import type { Metadata } from "next";
import { EmptyState } from "@/src/components/ui";
import { DEFAULT_TZ } from "@/src/lib/time";
import { requirePageUser } from "@/src/server/auth/dal";
import { GroupCard } from "@/src/features/group/GroupCard";
import { GroupsActions } from "@/src/features/group/GroupsActions";
import { getMyGroups } from "@/src/features/group/my-groups";

export const metadata: Metadata = { title: "Grupos" };

export default async function GroupsPage() {
  const user = await requirePageUser();
  const groups = await getMyGroups(user.id);

  return (
    <div className="grid grid-cols-1 gap-3">
      <h1 className="px-1 font-title text-ui-xl">Grupos</h1>
      <GroupsActions timezone={user.timezone || DEFAULT_TZ} />
      {groups.length ? (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 md:items-start">
          {groups.map((g) => (
            <li key={g.id}>
              <GroupCard group={g} viewerId={user.id} />
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          tone="blue"
          pose="podium"
          title="Todavía no estás en ningún grupo"
          description="Creá uno e invitá a tus amigos, o unite con el código que te pasaron."
        />
      )}
    </div>
  );
}
