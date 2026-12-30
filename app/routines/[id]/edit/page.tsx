import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AuthError } from "@/src/server/auth/errors";
import { requirePageUser } from "@/src/server/auth/dal";
import { getRoutineForEditor } from "@/src/server/routines/service";
import { RoutineEditorScreen } from "@/src/features/routines/RoutineEditorScreen";

export const metadata: Metadata = { title: "Editar rutina" };

export default async function EditRoutinePage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser();
  const { id } = await params;
  const routine = await getRoutineForEditor(user.id, id).catch((e: unknown) => {
    if (e instanceof AuthError && e.code === "NOT_FOUND") return null;
    throw e; // fallo de DB/red: que lo atrape el error boundary, no un 404 engañoso
  });
  if (!routine) notFound(); // no existe o no es tuya
  return <RoutineEditorScreen routine={routine} />;
}
