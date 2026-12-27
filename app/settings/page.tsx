import type { Metadata } from "next";
import Link from "next/link";
import { LinkButton, PageHeader } from "@/src/components/ui";
import { requirePageUser } from "@/src/server/auth/dal";
import { isAdmin } from "@/src/server/auth/admin";
import { SettingsMenu } from "@/src/features/account/SettingsMenu";
import { ThemePicker } from "@/src/features/account/ThemePicker";

export const metadata: Metadata = { title: "Ajustes" };

export default async function SettingsPage() {
  const user = await requirePageUser();
  return (
    <div className="mx-auto max-w-screen-sm">
      <PageHeader title="Ajustes" subtitle={user.email} back="/profile" />
      <div className="space-y-6">
        <ThemePicker />
        <SettingsMenu />
        {isAdmin(user) && (
          <LinkButton href="/admin/ejercicios" variant="secondary" fullWidth>
            Curaduría del catálogo
          </LinkButton>
        )}
        <p className="text-center text-sm">
          <Link href="/licenses" className="text-fg-subtle hover:text-fg hover:underline">
            Licencias
          </Link>
        </p>
      </div>
    </div>
  );
}
