import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requirePageUser } from "@/src/server/auth/dal";
import { getRoutineForEditor } from "@/src/server/routines/service";
import { getRoutineNotesLog } from "@/src/features/workout/server/history";
import { listActivityCategoriesForUser } from "@/src/features/workout/server/queries";
import { LiveEntry } from "@/src/features/workout/live/LiveEntry";
import { prisma } from "@/src/lib/db";

export const metadata: Metadata = { title: "Entrenando" };

/** Pantalla completa: `LiveWorkoutScreen` se dibuja como overlay fijo encima del shell (oculta la navegación). */
export default async function LiveRoutinePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;
  const routine = await getRoutineForEditor(user.id, id).catch(() => null);
  // Ajena o borrada. Si se borró puede quedar un entrenamiento a medias en el teléfono: eso lo mira `LiveEntry`.
  if (!routine && (await prisma.routine.count({ where: { id } })) > 0) notFound();
  const [categories, notesLog] = await Promise.all([listActivityCategoriesForUser(user.id), routine ? getRoutineNotesLog(user.id, id) : undefined]);
  return <LiveEntry key={id} id={id} routine={routine} categories={categories} notesLog={notesLog} tz={user.timezone} />;
}
