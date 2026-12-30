import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePageUser } from "@/src/server/auth/dal";
import { getPublicProfile } from "@/src/server/social/profile";
import { getUserBadges } from "@/src/server/badges";
import { listRoutines } from "@/src/server/routines/service";
import { getAwardsWon, getGroupSizes, getSeasonsTogether } from "@/src/features/profile/data";
import { getProfileStats } from "@/src/server/stats";
import { OwnProfile } from "@/src/features/profile/OwnProfile";

export const metadata: Metadata = { title: "Mi perfil" };

export default async function MyProfilePage() {
  const me = await requirePageUser();
  const [profile, badges, routines, stats, seasons, awards] = await Promise.all([
    getPublicProfile(me.id, me.id),
    getUserBadges(me.id, { withDates: true }),
    listRoutines(me.id),
    getProfileStats(me.id),
    getSeasonsTogether(me.id, me.id),
    getAwardsWon(me.id, me.id),
  ]);
  if (!profile) notFound();
  const groupSizes = await getGroupSizes(profile.sharedGroups.map((g) => g.id));
  return (
    <OwnProfile profile={profile} badges={badges} routines={routines} stats={stats} seasons={seasons} awards={awards} groupSizes={groupSizes} tz={me.timezone} />
  );
}
