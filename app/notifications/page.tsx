import type { Metadata } from "next";
import { LinkButton, PageHeader } from "@/src/components/ui";
import { NotificationsList } from "@/src/features/notifications/NotificationsList";
import { requirePageUser } from "@/src/server/auth/dal";
import { listNotifications } from "@/src/server/notifications/queries";
import { relationsFor } from "@/src/server/social/follows";

export const metadata: Metadata = { title: "Notificaciones" };

export default async function NotificationsPage() {
  const user = await requirePageUser();
  const { items, nextCursor } = await listNotifications(user.id, { limit: 20 });
  const followers = [...new Set(items.flatMap((i) => (i.type === "new_follower" && i.actor ? [i.actor.id] : [])))];
  const relations = await relationsFor(user.id, followers);
  return (
    <>
      <PageHeader
        title="Notificaciones"
        parent="/home"
        action={
          <LinkButton variant="secondary" size="sm" icon="settings" href="/settings/notifications" aria-label="Elegir qué notificaciones recibís">
            <span className="max-[374px]:hidden">Ajustes</span>
          </LinkButton>
        }
      />
      <NotificationsList initialItems={items} initialCursor={nextCursor} initialFollowing={followers.filter((id) => relations.get(id)?.isFollowing)} tz={user.timezone} />
    </>
  );
}
