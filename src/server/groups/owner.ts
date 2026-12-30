// Sin "server-only" a propósito: lo pueden importar los scripts con tsx.
import { prisma } from "@/src/lib/db";

/** Id del dueño del grupo, o null si el grupo no existe o todavía no tiene (falta correr `assign-group-owners`). */
export async function getGroupOwnerId(groupId: string): Promise<string | null> {
  const g = await prisma.group.findUnique({ where: { id: groupId }, select: { ownerId: true } });
  return g?.ownerId ?? null;
}
