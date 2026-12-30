import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthError } from "@/src/server/auth/errors";
import { requirePageUser } from "@/src/server/auth/dal";
import { getPublicRoutine, getRoutineLastUse } from "@/src/server/routines/service";
import { getRoutineNotesLog } from "@/src/features/workout/server/history";
import { routineShareUrl } from "@/src/server/routines/share-url";
import { RoutineDetailScreen } from "@/src/features/routines/RoutineDetailScreen";
import { toWho } from "@/src/lib/person";
import { localDateOf } from "@/src/lib/time";

export const metadata: Metadata = { title: "Rutina" };

/** Propia (cualquier visibilidad) o pública de otro; la privada de otro o inexistente → 404 (nunca 403). */
export default async function RoutinePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;
  const routine = await getPublicRoutine(user.id, id).catch((e: unknown) => {
    if (e instanceof AuthError && e.code === "NOT_FOUND") return null;
    throw e; // fallo de DB/red: que lo atrape el error boundary, no un 404 engañoso
  });
  if (!routine) notFound();
  const [notesLog, lastUse] = routine.isOwner
    ? await Promise.all([getRoutineNotesLog(user.id, routine.id), getRoutineLastUse(user.id, routine.id)])
    : [undefined, null];
  return (
    <RoutineDetailScreen
      routine={routine}
      owner={toWho(routine.owner)}
      shareUrl={routine.visibility === "public" ? routineShareUrl(routine.id) : null}
      notesLog={notesLog}
      lastUsedOn={lastUse && localDateOf(lastUse, user.timezone)}
      today={localDateOf(new Date(), user.timezone)}
    />
  );
}
