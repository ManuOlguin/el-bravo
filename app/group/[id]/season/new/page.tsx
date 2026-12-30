import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { AuthError, requirePageUser } from "@/src/server/auth/dal";
import { getSeasonFormData } from "@/src/features/season/form-data";
import { SeasonWizard } from "@/src/features/season/SeasonWizard";

export const metadata: Metadata = { title: "Nueva temporada" };

export default async function NewSeasonPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;
  let data;
  try {
    data = await getSeasonFormData(id, user.id);
  } catch (e) {
    if (e instanceof AuthError) notFound();
    throw e;
  }
  if (data.group.myRole !== "admin") redirect(`/group/${data.group.id}`);

  return <SeasonWizard group={data.group} categories={data.categories} today={data.today} otherSeasons={data.otherSeasons} />;
}
