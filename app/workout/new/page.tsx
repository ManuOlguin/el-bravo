import type { Metadata } from "next";
import { localDateOf } from "@/src/lib/time";
import { requirePageUser } from "@/src/server/auth/dal";
import { getRoutineForEditor, listRoutines } from "@/src/server/routines/service";
import { listActivityCategoriesForUser } from "@/src/features/workout/server/queries";
import { LogWorkoutScreen } from "@/src/features/workout/LogWorkoutScreen";

/** "Ahora" del request (la hora por defecto del formulario es ahora − duración). */
const requestTime = () => Date.now();

export const metadata: Metadata = { title: "Registrar entrenamiento" };

export default async function NewWorkoutPage({ searchParams }: { searchParams: Promise<{ routine?: string; category?: string }> }) {
  const user = await requirePageUser();
  const { routine: routineId, category } = await searchParams;
  const [categories, routines, initialRoutine] = await Promise.all([
    listActivityCategoriesForUser(user.id),
    listRoutines(user.id),
    routineId ? getRoutineForEditor(user.id, routineId).catch(() => null) : Promise.resolve(null),
  ]);
  return (
    <LogWorkoutScreen
      kind="create"
      categories={categories}
      routines={routines.map((r) => ({ id: r.id, name: r.name, exerciseCount: r.exerciseCount, setCount: r.setCount, lastUsedAt: r.lastUsedAt && localDateOf(r.lastUsedAt, user.timezone) }))}
      tz={user.timezone}
      nowMs={requestTime()}
      initialRoutine={initialRoutine}
      initialCategoryId={categories.find((c) => c.id === category)?.id ?? null}
    />
  );
}
