import type { Metadata } from "next";
import { PageHeader } from "@/src/components/ui";
import { SettingsMenu } from "@/src/features/account/SettingsMenu";
import { toWho } from "@/src/lib/person";
import { isAdmin } from "@/src/server/auth/admin";
import { requirePageUser } from "@/src/server/auth/dal";
import { getGoalState } from "@/src/server/stats/goal";

export const metadata: Metadata = { title: "Ajustes" };

export default async function SettingsPage() {
  const user = await requirePageUser();
  const goal = await getGoalState(user.id);
  return (
    <>
      <PageHeader title="Ajustes" parent="/profile" />
      <SettingsMenu who={toWho(user, user.id)} email={user.email} goal={goal} admin={isAdmin(user)} />
    </>
  );
}
