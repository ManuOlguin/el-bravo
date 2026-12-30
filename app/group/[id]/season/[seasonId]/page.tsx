import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Card, PageHeader } from "@/src/components/ui";
import { DeliveryButtons } from "@/src/features/season/ClosingModule";
import { getSeasonPageData } from "@/src/features/season/results-data";
import { openedNote } from "@/src/features/season/results-view";
import { SeasonResultsView } from "@/src/features/season/SeasonResultsView";
import { AuthError, requirePageUser } from "@/src/server/auth/dal";

export const metadata: Metadata = { title: "Temporada" };

/** Los resultados. Mientras se juega (o antes), la temporada vive en la página del grupo. */
export default async function SeasonPage({ params }: { params: Promise<{ id: string; seasonId: string }> }) {
  const user = await requirePageUser();
  const { id, seasonId } = await params;
  let data;
  try {
    data = await getSeasonPageData(id, seasonId, user);
  } catch (e) {
    if (e instanceof AuthError) notFound();
    throw e;
  }
  if (!data) notFound();

  const { season, group } = data;
  if (season.status === "upcoming" || season.status === "active") redirect(`/group/${group.id}`);
  if (data.canSeeResults) {
    return (
      <div className="mx-auto max-w-screen-sm">
        <SeasonResultsView data={data} />
      </div>
    );
  }

  // Sellada, o abierta y quien mira no es admin.
  if (!data.canSeeStandings) redirect(`/group/${group.id}`);
  return (
    <div className="mx-auto max-w-screen-sm">
      <PageHeader title="Vista previa" detail={`${season.name} · ${group.name}`} parent={`/group/${group.id}`} />
      <div className="grid grid-cols-1 gap-4">
        <Card>
          <p className="text-ui-sm">{openedNote(data.openedBy)}</p>
        </Card>
        <SeasonResultsView data={data} preview />
        <div>
          <DeliveryButtons groupId={group.id} seasonId={season.id} />
        </div>
      </div>
    </div>
  );
}
