import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { done, target, workout, workoutFixtures } from "@/tests/setup/workouts";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/activities/effects", async (orig) => ({
  ...(await orig<typeof import("@/src/server/activities/effects")>()),
  runActivityEffects: vi.fn(async () => ({ scoring: [], badges: [] })),
}));

import { createRoutine, getRoutineForEditor } from "@/src/server/routines/service";
import { createActivity, getActivityForEdit, updateActivity } from "./service";

const MIGRATION = "prisma/migrations/20261227120000_routine_links/migration.sql";
const backfill = () =>
  readFileSync(MIGRATION, "utf8").split("-- Backfill")[1].replace(/^\s*--.*$/gm, "").split(";").map((s) => s.trim()).filter(Boolean);
const links = (activityId: string) =>
  prisma.activityExercise.findMany({
    where: { activityId }, orderBy: { position: "asc" },
    select: { routineExerciseId: true, sets: { orderBy: { position: "asc" }, select: { routineSetId: true } } },
  });

describe("enlace de los entrenamientos con la rutina", () => {
  beforeEach(resetDb);

  it("guarda los enlaces válidos y vuelven al editar", async () => {
    const { user, cat, bench } = await workoutFixtures();
    const { routineId } = await createRoutine(user.id, { name: "A", exercises: [{ exerciseId: bench.id, restSeconds: null, notes: null, sets: [target, target] }] });
    const [re] = (await getRoutineForEditor(user.id, routineId)).exercises;
    const { activityId } = await createActivity(user.id, workout(cat.id, routineId, [
      { exerciseId: bench.id, notes: null, routineExerciseId: re.id, sets: [done({ routineSetId: re.sets[1].id }), done({ routineSetId: "inventado" })] },
    ]));
    const expected = [{ routineExerciseId: re.id, sets: [{ routineSetId: re.sets[1].id }, { routineSetId: null }] }];
    expect(await links(activityId)).toEqual(expected);
    await updateActivity(user.id, activityId, await getActivityForEdit(user.id, activityId));
    expect(await links(activityId)).toEqual(expected);
  });

  it("no enlaza con otro ejercicio, con otra rutina ni sin rutina", async () => {
    const { user, cat, bench, row } = await workoutFixtures();
    const { routineId } = await createRoutine(user.id, { name: "A", exercises: [{ exerciseId: bench.id, restSeconds: null, notes: null, sets: [target] }] });
    const [re] = (await getRoutineForEditor(user.id, routineId)).exercises;
    const b = await createRoutine(user.id, { name: "B", exercises: [{ exerciseId: bench.id, restSeconds: null, notes: null, sets: [target] }] });
    const entry = (exerciseId: string) => [{ exerciseId, notes: null, routineExerciseId: re.id, sets: [done({ routineSetId: re.sets[0].id })] }];
    const cases = [
      workout(cat.id, routineId, entry(row.id), { clientRequestId: "1" }),
      workout(cat.id, b.routineId, entry(bench.id), { clientRequestId: "2" }),
      workout(cat.id, null, entry(bench.id), { clientRequestId: "3" }),
    ];
    for (const c of cases) {
      const { activityId } = await createActivity(user.id, c);
      expect(await links(activityId)).toEqual([{ routineExerciseId: null, sets: [{ routineSetId: null }] }]);
    }
  });

  it("la migración enlaza lo viejo por ejercicio y posición, no cruza rutinas y se puede repetir", async () => {
    const { user, cat, bench, row } = await workoutFixtures();
    const { routineId } = await createRoutine(user.id, { name: "A", exercises: [
      { exerciseId: bench.id, restSeconds: null, notes: null, sets: [target, target] },
      { exerciseId: row.id, restSeconds: null, notes: null, sets: [target] },
      { exerciseId: bench.id, restSeconds: null, notes: null, sets: [target] },
    ] });
    await createRoutine(user.id, { name: "B", exercises: [{ exerciseId: bench.id, restSeconds: null, notes: null, sets: [target] }] });
    const r = (await getRoutineForEditor(user.id, routineId)).exercises;
    // Saltó el remo e hizo una serie de más en el segundo press.
    const { activityId } = await createActivity(user.id, workout(cat.id, routineId, [
      { exerciseId: bench.id, notes: null, sets: [done()] },
      { exerciseId: bench.id, notes: null, sets: [done(), done()] },
    ]));
    const free = await createActivity(user.id, workout(cat.id, null, [{ exerciseId: bench.id, notes: null, sets: [done()] }], { clientRequestId: "libre" }));
    // Ya enlazado a mano: repetir la migración no lo pisa.
    const linked = await createActivity(user.id, workout(cat.id, routineId, [
      { exerciseId: bench.id, notes: null, routineExerciseId: r[2].id, sets: [done({ routineSetId: r[2].sets[0].id })] },
    ], { clientRequestId: "enlazado" }));
    for (let i = 0; i < 2; i++) for (const sql of backfill()) await prisma.$executeRawUnsafe(sql);
    expect(await links(activityId)).toEqual([
      { routineExerciseId: r[0].id, sets: [{ routineSetId: r[0].sets[0].id }] },
      { routineExerciseId: r[2].id, sets: [{ routineSetId: r[2].sets[0].id }, { routineSetId: null }] },
    ]);
    expect(await links(free.activityId)).toEqual([{ routineExerciseId: null, sets: [{ routineSetId: null }] }]);
    expect(await links(linked.activityId)).toEqual([{ routineExerciseId: r[2].id, sets: [{ routineSetId: r[2].sets[0].id }] }]);
  });
});
