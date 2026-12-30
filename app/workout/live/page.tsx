import type { Metadata } from "next";
import { BLANK_LIVE_ID } from "@/src/features/workout/live-draft";
import { LiveWorkoutScreen } from "@/src/features/workout/LiveWorkoutScreen";
import { listActivityCategoriesForUser } from "@/src/features/workout/server/queries";
import { requirePageUser } from "@/src/server/auth/dal";

export const metadata: Metadata = { title: "Entrenando" };

/** Entrenamiento en blanco: la misma pantalla en vivo, sin rutina. Los ejercicios se suman ahí. */
export default async function BlankLivePage() {
  const user = await requirePageUser();
  const categories = await listActivityCategoriesForUser(user.id);
  return <LiveWorkoutScreen liveId={BLANK_LIVE_ID} routine={null} categories={categories} tz={user.timezone} />;
}
