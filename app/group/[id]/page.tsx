import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/src/components/ui";
import { AuthError, requirePageUser } from "@/src/server/auth/dal";
import { canInvite, isGroupOwner } from "@/src/server/groups/permissions";
import { GroupActivity } from "@/src/features/group/GroupActivity";
import { GroupTop } from "@/src/features/group/GroupTop";
import { getGroupPageData } from "@/src/features/group/page-data";
import { editableSeasons } from "@/src/features/group/panel-state";
import { PastSeasonsSection } from "@/src/features/group/PastSeasonsSection";
import { SeasonPanel } from "@/src/features/group/SeasonPanel";
import { AwardsAtStake } from "@/src/features/season/AwardsAtStake";

export const metadata: Metadata = { title: "Grupo" };

export default async function GroupPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;

  let data;
  try {
    data = await getGroupPageData(id, user);
  } catch (e) {
    if (e instanceof AuthError) notFound();
    throw e;
  }

  const { group, viewer, current, upcoming, published, past, feed, today, board, average, categoryNames, myWeek, openedBy } = data;
  const active = current?.status === "active" ? current : null;

  // En el teléfono: temporada, actividad, anteriores (los envoltorios son `contents` y manda `order-*`).
  // Desde md, la temporada y las anteriores a la izquierda.
  return (
    <>
      <GroupTop group={group} viewerId={viewer.id} seasons={{ active, editable: editableSeasons(current, upcoming, isGroupOwner(group, viewer.id)), hasCurrent: !!active }} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
        <div className="contents md:grid md:grid-cols-1 md:gap-4">
          <SeasonPanel {...{ group, viewer, today, current, upcoming, published, board, average, categoryNames, myWeek }} />
          {active?.showAwards && active.awards.length ? (
            <Suspense fallback={<Skeleton className="h-40" />}>
              <AwardsAtStake season={active} people={board?.rows ?? []} />
            </Suspense>
          ) : null}
          <div className="order-2 empty:hidden md:order-none">
            <PastSeasonsSection groupId={group.id} seasons={published ? past.filter((s) => s.id !== published.id) : past} />
          </div>
        </div>
        <div className="order-1 md:order-none">
          <GroupActivity
            groupId={group.id}
            groupName={group.name}
            memberIds={group.members.map((m) => m.userId)}
            initial={feed}
            viewer={{ id: user.id, name: user.name }}
            timezone={user.timezone}
            canInvite={canInvite(group, { userId: viewer.id, role: viewer.role })}
            isAdmin={viewer.role === "admin"}
            openedBy={openedBy}
          />
        </div>
      </div>
    </>
  );
}
