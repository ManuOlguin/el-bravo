import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ClosedSeason } from "@/src/features/season/ClosedSeason";
import { getSeasonFormData } from "@/src/features/season/form-data";
import { SeasonWizard } from "@/src/features/season/SeasonWizard";
import { AuthError, requirePageUser } from "@/src/server/auth/dal";

export const metadata: Metadata = { title: "Editar temporada" };

export default async function EditSeasonPage({ params }: { params: Promise<{ id: string; seasonId: string }> }) {
  const user = await requirePageUser();
  const { id, seasonId } = await params;
  let data;
  try {
    data = await getSeasonFormData(id, user.id, seasonId);
  } catch (e) {
    if (e instanceof AuthError) notFound();
    throw e;
  }
  const { group, season } = data;
  if (!season) notFound();
  if (group.myRole !== "admin") redirect(`/group/${group.id}`);
  if (season.status === "finalized" || (season.status === "ended" && !group.isOwner))
    return <ClosedSeason status={season.status} groupId={group.id} seasonId={season.id} isOwner={group.isOwner} ownerName={group.ownerName} endPassed={season.endDate < data.today} />;
  // Al reabrirla la pantalla es la misma: con la clave, el asistente arranca con los datos de ahora.
  return <SeasonWizard key={season.id} group={group} categories={data.categories} today={data.today} otherSeasons={data.otherSeasons} season={season} />;
}
