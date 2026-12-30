import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { PdfScreen } from "@/src/features/season/delivery/PdfScreen";
import { getSeasonPageData } from "@/src/features/season/results-data";
import { awardRules } from "@/src/features/season/rules-text";
import { awaitingResults } from "@/src/features/season/types";
import { AuthError, requirePageUser } from "@/src/server/auth/dal";
import { SEASON_AWARD_TYPES } from "@/src/server/scoring/awards";

export const metadata: Metadata = { title: "Resultados en PDF" };

/** Para bajar los resultados. No los abre: al navegador no le llega ningún ganador, y queda registrado recién al bajar el PDF. */
export default async function ResultsPdfPage({ params }: { params: Promise<{ id: string; seasonId: string }> }) {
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
  const { group, season, viewer } = data;
  if (viewer.role !== "admin" || !(data.canSeeResults || awaitingResults(season))) redirect(`/group/${group.id}`);

  const [first] = awardRules([...season.awards].sort((a, b) => SEASON_AWARD_TYPES.indexOf(a.awardType) - SEASON_AWARD_TYPES.indexOf(b.awardType)));
  return (
    <PdfScreen
      groupId={group.id}
      groupName={group.name}
      seasonId={season.id}
      seasonName={season.name}
      awards={season.awards.length}
      published={data.canSeeResults}
      opened={season.resultsOpenedAt !== null}
      sample={first ? { name: first.name, detail: first.description } : null}
    />
  );
}
