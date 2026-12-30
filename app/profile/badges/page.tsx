import type { Metadata } from "next";
import { PageHeader } from "@/src/components/ui";
import { BadgesScreen } from "@/src/features/badges";
import { requirePageUser } from "@/src/server/auth/dal";
import { getUserBadges } from "@/src/server/badges";

export const metadata: Metadata = { title: "Tus insignias" };

export default async function MyBadgesPage() {
  const me = await requirePageUser();
  const badges = await getUserBadges(me.id, { withDates: true });
  return (
    <>
      <PageHeader title="Tus insignias" parent="/profile" />
      <BadgesScreen badges={badges} own tz={me.timezone} />
    </>
  );
}
