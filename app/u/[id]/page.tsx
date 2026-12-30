import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/src/components/ui";
import { getAwardsWon, getGroupSizes, getMutualFollowers, getSportsOf, getSeasonsTogether } from "@/src/features/profile/data";
import { PersonProfile } from "@/src/features/profile/PersonProfile";
import { prisma } from "@/src/lib/db";
import { personName } from "@/src/lib/person";
import { requirePageUser } from "@/src/server/auth/dal";
import { getUserBadges } from "@/src/server/badges";
import { listPublicRoutines } from "@/src/server/routines/service";
import { getPublicProfile } from "@/src/server/social/profile";
import { getProfileStats } from "@/src/server/stats";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const u = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, deletedAt: true } });
  return { title: u ? personName(u) : "Perfil" };
}

export default async function PublicProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requirePageUser();
  const { id } = await params;
  if (id === viewer.id) redirect("/profile");
  const profile = await getPublicProfile(viewer.id, id);
  if (!profile) notFound();
  const [badges, stats, routines, mutual, seasons, awards, groupSizes, sports] = await Promise.all([
    getUserBadges(id, { withDates: true }),
    getProfileStats(id),
    listPublicRoutines(id),
    getMutualFollowers(viewer.id, id),
    getSeasonsTogether(viewer.id, id),
    getAwardsWon(viewer.id, id),
    getGroupSizes(profile.sharedGroups.map((g) => g.id)),
    getSportsOf(profile.recentActivities.map((a) => a.id)),
  ]);
  return (
    <>
      <PageHeader title={personName(profile.user)} parent="/u" />
      <PersonProfile
        profile={profile}
        stats={stats}
        badges={badges}
        routines={routines}
        mutual={mutual}
        seasons={seasons}
        awards={awards}
        groupSizes={groupSizes}
        sports={sports}
        tz={viewer.timezone}
      />
    </>
  );
}
