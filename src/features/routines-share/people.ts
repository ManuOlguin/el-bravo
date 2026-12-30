import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/src/lib/db";
import { listPublicRoutines, type RoutineSummary } from "@/src/server/routines/service";
import { ACTIVE_MEMBERSHIP, isFollowing, searchUsers, type UserSummary } from "@/src/server/social/follows";

export type RoutinePerson = UserSummary & { routineCount: number; isFollowing: boolean };
export type PersonRoutine = RoutineSummary & { copied: boolean };

const PUBLIC = { visibility: "public" } as const;
const summary = { id: true, name: true, photoUrl: true } as const;
const followedBy = (viewerId: string): Prisma.UserWhereInput => ({ followers: { some: { followerId: viewerId } } });
const inGroupWith = (viewerId: string): Prisma.UserWhereInput => ({
  groupMembers: { some: { ...ACTIVE_MEMBERSHIP, group: { members: { some: { userId: viewerId, ...ACTIVE_MEMBERSHIP } } } } },
});
/** Tu gente: a quienes seguís y con quienes compartís un grupo. La misma gente cuyos entrenamientos podés ver. */
const mine = (viewerId: string): Prisma.UserWhereInput => ({ id: { not: viewerId }, isActive: true, OR: [followedBy(viewerId), inGroupWith(viewerId)] });

const MAX_PEOPLE = 40;

/** Tu gente con al menos una rutina pública: primero a quienes seguís, después la de tus grupos; cada mitad por nombre. */
export async function listRoutinePeople(viewerId: string): Promise<{ people: RoutinePerson[]; mineCount: number }> {
  const find = (where: Prisma.UserWhereInput, take: number) =>
    prisma.user.findMany({
      where: { AND: [mine(viewerId), where], routines: { some: PUBLIC } },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      take,
      select: { ...summary, _count: { select: { routines: { where: PUBLIC } } } },
    });
  const [followed, mineCount] = await Promise.all([find(followedBy(viewerId), MAX_PEOPLE), prisma.user.count({ where: mine(viewerId) })]);
  // El tope se completa después: la gente de un grupo grande no deja afuera a quienes seguís.
  const mates = followed.length < MAX_PEOPLE ? await find({ NOT: followedBy(viewerId) }, MAX_PEOPLE - followed.length) : [];
  const toPerson = (isFollowing: boolean) => ({ _count, ...u }: (typeof followed)[number]): RoutinePerson => ({ ...u, routineCount: _count.routines, isFollowing });
  return { people: [...followed.map(toPerson(true)), ...mates.map(toPerson(false))], mineCount };
}

/** Buscar a una persona por nombre (la misma búsqueda que "Personas"), con cuántas rutinas públicas tiene y si es de tu gente. */
export async function searchRoutinePeople(viewerId: string, query: string): Promise<{ mine: RoutinePerson[]; others: RoutinePerson[] }> {
  const found = await searchUsers(viewerId, query);
  if (found.length === 0) return { mine: [], others: [] };
  const ids = found.map((u) => u.id);
  const [counts, mates] = await Promise.all([
    prisma.routine.groupBy({ by: ["userId"], where: { userId: { in: ids }, ...PUBLIC }, _count: { _all: true } }),
    prisma.user.findMany({ where: { id: { in: ids }, ...inGroupWith(viewerId) }, select: { id: true } }),
  ]);
  const countOf = new Map(counts.map((c) => [c.userId, c._count._all]));
  const mate = new Set(mates.map((m) => m.id));
  const people = found.map((u) => ({ id: u.id, name: u.name, photoUrl: u.photoUrl, isFollowing: u.isFollowing, routineCount: countOf.get(u.id) ?? 0 }));
  return { mine: people.filter((p) => p.isFollowing || mate.has(p.id)), others: people.filter((p) => !p.isFollowing && !mate.has(p.id)) };
}

/** Las rutinas públicas de una persona, y cuáles ya copiaste. `null` si no hay a quién mostrar. */
export async function listPersonRoutines(viewerId: string, ownerId: string): Promise<{ person: RoutinePerson; routines: PersonRoutine[] } | null> {
  if (ownerId === viewerId) return null;
  const user = await prisma.user.findFirst({ where: { id: ownerId, isActive: true }, select: summary });
  if (!user) return null;
  const [routines, following] = await Promise.all([listPublicRoutines(ownerId), isFollowing(viewerId, ownerId)]);
  const copies = routines.length
    ? await prisma.routine.findMany({ where: { userId: viewerId, copiedFromRoutineId: { in: routines.map((r) => r.id) } }, select: { copiedFromRoutineId: true } })
    : [];
  const copied = new Set(copies.map((c) => c.copiedFromRoutineId));
  return { person: { ...user, routineCount: routines.length, isFollowing: following }, routines: routines.map((r) => ({ ...r, copied: copied.has(r.id) })) };
}
