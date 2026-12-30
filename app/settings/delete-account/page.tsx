import type { Metadata } from "next";
import { cookies } from "next/headers";
import { PageHeader } from "@/src/components/ui";
import { getDeleteAccountInfo } from "@/src/server/account/delete";
import { DELETED_COOKIE } from "@/src/server/account/delete/confirm";
import { getSession, requirePageUser } from "@/src/server/auth/dal";
import { AccountDeleted } from "./AccountDeleted";
import { DeleteAccountForm } from "./DeleteAccountForm";
import { OwnedGroups } from "./OwnedGroups";

/** La acción hereda este tope: después de responder, borra los entrenamientos y las fotos. Si no alcanza, sigue el repaso diario. */
export const maxDuration = 300;

export const metadata: Metadata = { title: "Borrar mi cuenta" };

export default async function DeleteAccountPage() {
  // Al terminar la acción, Next vuelve a dibujar esta página ya sin sesión: en vez de ir a /login, la despedida.
  if (!(await getSession()) && (await cookies()).get(DELETED_COOKIE)) return <AccountDeleted />;
  const user = await requirePageUser();
  const { blocking, soloGroups } = await getDeleteAccountInfo(user.id);
  return (
    <div className="mx-auto max-w-screen-sm">
      <PageHeader title="Borrar mi cuenta" parent="/settings" />
      {blocking.length > 0 ? <OwnedGroups groups={blocking} /> : <DeleteAccountForm soloGroups={soloGroups.map((g) => g.name)} />}
    </div>
  );
}
