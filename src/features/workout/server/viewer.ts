import "server-only";
import { canViewUserActivities } from "@/src/server/social/reactions";
import { getWorkoutDetail } from "./queries";

/**
 * Un entrenamiento como lo ve `viewerId`, o `null` si no puede verlo (el mismo permiso que las reacciones: dueño,
 * seguidor o compañero de grupo). La nota privada (`notes`) y las de cada ejercicio salen solo hacia su dueño; la pública, hacia quien ve el entrenamiento.
 */
export async function getWorkoutFor(viewerId: string, id: string) {
  const w = await getWorkoutDetail(id);
  if (!w || !(await canViewUserActivities(viewerId, w.userId))) return null;
  if (w.userId === viewerId) return w;
  return { ...w, notes: null, exercises: w.exercises.map((e) => ({ ...e, notes: null })) };
}
