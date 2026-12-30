import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Delivery } from "@/src/features/season/delivery/Delivery";
import { deliveryOf } from "@/src/features/season/delivery/build";
import { getSeasonPageData } from "@/src/features/season/results-data";
import { AuthError, requirePageUser } from "@/src/server/auth/dal";

export const metadata: Metadata = { title: "La entrega" };

/** La entrega de premios. Existe solo con los resultados publicados. */
export default async function DeliveryPage({ params }: { params: Promise<{ id: string; seasonId: string }> }) {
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
  if (!data.canSeeResults) redirect(`/group/${data.group.id}`);
  return <Delivery data={deliveryOf(data)} />;
}
