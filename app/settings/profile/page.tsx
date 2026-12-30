import type { Metadata } from "next";
import { prisma } from "@/src/lib/db";
import { requirePageUser } from "@/src/server/auth/dal";
import { EditProfileForm } from "@/src/features/account/EditProfileForm";
import { otherTimezones } from "@/src/features/account/timezones";
import { getGoalState } from "@/src/server/stats/goal";

export const metadata: Metadata = { title: "Editar perfil" };

export default async function SettingsProfilePage() {
  const session = await requirePageUser();
  const [{ timezoneSource, ...user }, goal] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      where: { id: session.id },
      select: { id: true, name: true, email: true, bio: true, photoUrl: true, weeklyGoal: true, timezone: true, timezoneSource: true },
    }),
    getGoalState(session.id),
  ]);
  return <EditProfileForm initial={user} goal={goal} timezoneSource={timezoneSource} otherTimezones={otherTimezones()} />;
}
