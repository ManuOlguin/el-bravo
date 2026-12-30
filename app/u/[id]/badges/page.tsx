import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/src/components/ui";
import { BadgesScreen } from "@/src/features/badges";
import { prisma } from "@/src/lib/db";
import { personName } from "@/src/lib/person";
import { requirePageUser } from "@/src/server/auth/dal";
import { getEarnedBadges } from "@/src/server/badges";

export const metadata: Metadata = { title: "Insignias" };

export default async function PersonBadgesPage({ params }: { params: Promise<{ id: string }> }) {
  const viewer = await requirePageUser();
  const { id } = await params;
  if (id === viewer.id) redirect("/profile/badges");
  const user = await prisma.user.findUnique({ where: { id }, select: { id: true, name: true, deletedAt: true, isActive: true } });
  if (!user?.isActive) notFound();
  const { badges } = await getEarnedBadges(id);
  return (
    <>
      <PageHeader title="Insignias" detail={personName(user)} parent={`/u/${id}`} />
      <BadgesScreen badges={badges} own={false} tz={viewer.timezone} />
    </>
  );
}
