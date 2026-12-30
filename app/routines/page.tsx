import type { Metadata } from "next";
import { RoutinesScreen } from "@/src/features/routines/RoutinesScreen";
import { localDateOf } from "@/src/lib/time";
import { requirePageUser } from "@/src/server/auth/dal";
import { listRoutineCards } from "@/src/server/routines/service";
import { routineShareUrl } from "@/src/server/routines/share-url";

export const metadata: Metadata = { title: "Rutinas" };

export default async function RoutinesPage() {
  const user = await requirePageUser();
  const routines = await listRoutineCards(user.id);
  return (
    <RoutinesScreen
      today={localDateOf(new Date(), user.timezone)}
      routines={routines.map((r) => ({
        id: r.id,
        name: r.name,
        exerciseCount: r.exerciseCount,
        setCount: r.setCount,
        muscles: r.muscles,
        visibility: r.visibility,
        uses: r.uses,
        lastUsedOn: r.lastUsedAt && localDateOf(r.lastUsedAt, user.timezone),
        usualMinutes: r.usualMinutes,
        shareUrl: r.visibility === "public" ? routineShareUrl(r.id) : null,
      }))}
    />
  );
}
