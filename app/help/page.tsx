import type { Metadata } from "next";
import { Card, ListRow, PageHeader } from "@/src/components/ui";
import { CHANGELOG_VERSION } from "@/src/features/home/changelog";
import { requirePageUser } from "@/src/server/auth/dal";

export const metadata: Metadata = { title: "Ayuda" };

export default async function HelpPage() {
  await requirePageUser();
  return (
    <>
      <PageHeader title="Ayuda" parent="/settings" />
      <div className="grid grid-cols-1 gap-3">
        <Card tone="gray">
          <ul className="grid grid-cols-1 gap-2">
            <ListRow className="px-0" title="Cómo funciona El Bravo" detail="Puntos, semana, racha y temporada" href="/help/how" />
            <ListRow className="px-0" title="Contanos un problema" detail="Algo falló o no se entiende" href="/help/report" />
          </ul>
        </Card>
        <p className="text-center text-ui-xs text-fg-muted">El Bravo {CHANGELOG_VERSION}</p>
      </div>
    </>
  );
}
