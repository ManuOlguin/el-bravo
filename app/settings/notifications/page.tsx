import type { Metadata } from "next";
import { PageHeader } from "@/src/components/ui";
import { PreferencesForm } from "@/src/features/notifications/PreferencesForm";
import { requirePageUser } from "@/src/server/auth/dal";
import { isEmailEnabled } from "@/src/server/notifications/email";
import { getUserPreferences } from "@/src/server/notifications/preferences";
import { isPushEnabled, listPushDevices } from "@/src/server/notifications/push";

export const metadata: Metadata = { title: "Ajustes de notificaciones" };

export default async function NotificationSettingsPage() {
  const user = await requirePageUser();
  const [{ rows, weeklyDigest }, devices] = await Promise.all([getUserPreferences(user.id), listPushDevices(user.id)]);
  return (
    <>
      <PageHeader title="Notificaciones" parent="/settings" />
      <PreferencesForm
        initialRows={rows}
        initialWeeklyDigest={weeklyDigest}
        emailEnabled={isEmailEnabled()}
        vapidPublicKey={isPushEnabled() ? process.env.VAPID_PUBLIC_KEY! : null}
        devices={devices}
        tz={user.timezone}
      />
    </>
  );
}
