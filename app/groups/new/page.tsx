import type { Metadata } from "next";
import { PageHeader } from "@/src/components/ui";
import { DEFAULT_TZ } from "@/src/lib/time";
import { requirePageUser } from "@/src/server/auth/dal";
import { GroupCreateForm } from "@/src/features/group/GroupCreateForm";

export const metadata: Metadata = { title: "Crear grupo" };

/** El camino normal es la hoja de Grupos; esta ruta queda para los links que ya existen. */
export default async function NewGroupPage() {
  const user = await requirePageUser();
  return (
    <div className="mx-auto max-w-screen-sm">
      <PageHeader title="Crear grupo" parent="/groups" />
      <GroupCreateForm timezone={user.timezone || DEFAULT_TZ} />
    </div>
  );
}
