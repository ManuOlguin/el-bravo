import "server-only";
import { prisma } from "@/src/lib/db";
import { localDateOf } from "@/src/lib/time";
import { listRoutines } from "@/src/server/routines/service";
import { orderForSheet, type TrainRoutine } from "./order";

/** Las rutinas para la hoja "Entrenar", ya en orden, y qué día es para la persona. Dos consultas: sin lo que suele durar cada una. */
export async function getTrainRoutines(userId: string, opts: { now?: Date; tz?: string } = {}): Promise<{ routines: TrainRoutine[]; today: string }> {
  const tz = opts.tz ?? (await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { timezone: true } })).timezone;
  const today = localDateOf(opts.now ?? new Date(), tz);
  const list = (await listRoutines(userId)).map(
    (r): TrainRoutine => ({ id: r.id, name: r.name, exerciseCount: r.exerciseCount, muscles: r.muscles, uses: r.uses, lastUsedOn: r.lastUsedAt ? localDateOf(r.lastUsedAt, tz) : null })
  );
  return { routines: orderForSheet(list, today), today };
}
