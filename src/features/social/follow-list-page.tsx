import { notFound } from "next/navigation";
import { PageHeader } from "@/src/components/ui";
import { firstName } from "@/src/features/profile/labels";
import { prisma } from "@/src/lib/db";
import { personName } from "@/src/lib/person";
import { requirePageUser } from "@/src/server/auth/dal";
import { listFollowers, listFollowing, relationsFor } from "@/src/server/social/follows";
import { UserList } from "./UserList";

/** Página compartida de `/u/[id]/followers` y `/u/[id]/following`. */
export async function FollowListPage({ userId, kind }: { userId: string; kind: "followers" | "following" }) {
  const viewer = await requirePageUser();
  const owner = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, isActive: true } });
  if (!owner?.isActive) notFound();

  const users = kind === "followers" ? await listFollowers(userId) : await listFollowing(userId);
  const relations = await relationsFor(
    viewer.id,
    users.map((u) => u.id)
  );
  const own = viewer.id === userId;
  const name = firstName(personName(owner));
  const title = kind === "followers" ? (own ? "Tus seguidores" : `Seguidores de ${name}`) : `Seguidos por ${own ? "vos" : name}`;
  const emptyTitle =
    kind === "followers" ? `Todavía no ${own ? "tenés" : "tiene"} seguidores` : `Todavía no ${own ? "seguís" : "sigue"} a nadie`;
  return (
    <>
      <PageHeader title={title} parent={own ? "/profile" : `/u/${userId}`} />
      <UserList users={users.map((u) => ({ ...u, relation: u.id === viewer.id ? null : (relations.get(u.id) ?? null) }))} emptyTitle={emptyTitle} />
    </>
  );
}
