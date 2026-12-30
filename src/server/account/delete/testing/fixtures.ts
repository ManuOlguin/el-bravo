// Datos para los tests de integración del borrado de cuenta (no se importa desde producción).
import { prisma } from "@/src/lib/db";
import { addDays, localDateToDbDate, zonedToUtc } from "@/src/lib/time";

export const TZ = "America/Argentina/Buenos_Aires";
export const BASE = "https://media.test";
/** Lunes 2/11/2026. "Ahora" es el miércoles 11/11. */
export const MONDAY = "2026-11-02";
export const NOW = new Date("2026-11-11T15:00:00Z");

let n = 0;
export const makeUser = (name: string, data: { photoUrl?: string; passwordHash?: string } = {}) =>
  prisma.user.create({ data: { email: `${name.toLowerCase()}-${++n}@secreto.com`, passwordHash: "x", name, ...data } });

export const makeCategory = () => prisma.activityCategory.create({ data: { slug: `gym-${++n}`, name: "Gym" } });

/** Grupo con la primera persona como dueña y admin. */
export const makeGroup = (name: string, userIds: string[]) =>
  prisma.group.create({
    data: {
      name,
      timezone: TZ,
      ownerId: userIds[0],
      createdBy: userIds[0],
      members: { create: userIds.map((userId, i) => ({ userId, role: i === 0 ? ("admin" as const) : ("member" as const) })) },
    },
  });

export const makeSeason = (
  groupId: string,
  categoryId: string,
  userIds: string[],
  o: { start?: string; end: string; reveal?: "auto" | "manual"; bonus?: number }
) =>
  prisma.season.create({
    data: {
      groupId,
      name: `T${++n}`,
      startDate: localDateToDbDate(o.start ?? MONDAY),
      endDate: localDateToDbDate(o.end),
      weeklyGoal: 2,
      resultsReveal: o.reveal ?? "manual",
      categories: { create: [{ activityCategoryId: categoryId, weight: 1 }] },
      awards: { create: [{ awardType: "most_days", bonusPoints: o.bonus ?? 0 }] },
      members: { create: userIds.map((userId) => ({ userId })) },
    },
  });

/** Un entrenamiento de 45 minutos por día, desde `from`, cargado en el momento: una foto solo cuenta lo que ya estaba cargado. */
export async function train(userId: string, categoryId: string, from: string, days: number) {
  const out = [];
  for (let i = 0; i < days; i++) {
    const startedAt = zonedToUtc(addDays(from, i), "18:00", TZ);
    out.push(await prisma.activity.create({ data: { userId, activityCategoryId: categoryId, startedAt, createdAt: startedAt, durationMinutes: 45, notes: "privado" } }));
  }
  return out;
}

export const addPhoto = (activityId: string, name = "f") =>
  prisma.activityMedia.create({
    data: {
      activityId,
      url: `${BASE}/activities/${activityId}/${name}.webp`,
      storageKey: `activities/${activityId}/${name}.webp`,
      thumbUrl: `${BASE}/activities/${activityId}/${name}-thumb.webp`,
    },
  });
