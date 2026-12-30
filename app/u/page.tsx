import type { Metadata } from "next";
import { PageHeader } from "@/src/components/ui";
import { requirePageUser } from "@/src/server/auth/dal";
import { getFollowSuggestions, relationsFor } from "@/src/server/social/follows";
import { UserSearch } from "@/src/features/social/UserSearch";
import { UserList } from "@/src/features/social/UserList";

export const metadata: Metadata = { title: "Buscar personas" };

export default async function PeoplePage() {
  const viewer = await requirePageUser();
  const suggestions = await getFollowSuggestions(viewer.id, 10);
  const relations = await relationsFor(
    viewer.id,
    suggestions.map((u) => u.id)
  );
  return (
    <>
      <PageHeader title="Personas" parent="/home" />
      <UserSearch>
        {suggestions.length > 0 ? (
          <section aria-labelledby="suggestions-title">
            <h2 id="suggestions-title" className="flex min-h-10 items-center px-1 font-title text-ui-md text-pink">
              De tus grupos
            </h2>
            <UserList users={suggestions.map((u) => ({ ...u, relation: relations.get(u.id) ?? { isFollowing: false, followsMe: false } }))} emptyTitle="" />
          </section>
        ) : null}
      </UserSearch>
    </>
  );
}
