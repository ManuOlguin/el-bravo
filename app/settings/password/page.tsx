import type { Metadata } from "next";
import { PageHeader } from "@/src/components/ui";
import { ChangePasswordForm } from "@/src/features/account/ChangePasswordForm";
import { requirePageUser } from "@/src/server/auth/dal";

export const metadata: Metadata = { title: "Cambiar contraseña" };

export default async function SettingsPasswordPage() {
  await requirePageUser();
  return (
    <>
      <PageHeader title="Cambiar contraseña" parent="/settings" />
      <ChangePasswordForm />
    </>
  );
}
