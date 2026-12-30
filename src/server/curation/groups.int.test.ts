import { describe, it, expect, beforeEach, vi } from "vitest";
import { resetDb, prisma } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));

import { loadCurationGroups } from "./groups";

describe("loadCurationGroups", () => {
  beforeEach(resetDb);

  it("agrupa solo ejercicios propios y cuenta usuarios, rutinas y alias", async () => {
    const [ana, beto] = await Promise.all(
      ["ana", "beto"].map((n) => prisma.user.create({ data: { email: `${n}@x.test`, passwordHash: "x", name: n } }))
    );
    await prisma.exercise.create({ data: { slug: "oficial", name: "Remo Hammer" } }); // catálogo: se ignora
    const a = await prisma.exercise.create({ data: { slug: "a", name: "Remo Hammer", createdByUserId: ana.id } });
    await prisma.exercise.create({ data: { slug: "b", name: "remo hamer", createdByUserId: beto.id, source: "ai" } });
    await prisma.exercise.create({ data: { slug: "c", name: "Sentadilla búlgara", createdByUserId: ana.id } });
    const b = await prisma.exercise.findUniqueOrThrow({ where: { slug: "b" } });
    const [r1, r2, r3] = await Promise.all(["R1", "R2", "R3"].map((name) => prisma.routine.create({ data: { name, userId: ana.id } })));
    // Conteos asimétricos (3 rutinas, 4 entrenamientos, 2 ejercicios) para detectar mapeos cruzados.
    // r1 usa las dos variantes (cuenta una vez); r2 usa una.
    await prisma.routineExercise.createMany({
      data: [
        { routineId: r1.id, exerciseId: a.id, position: 0 },
        { routineId: r1.id, exerciseId: b.id, position: 1 },
        { routineId: r2.id, exerciseId: b.id, position: 0 },
        { routineId: r3.id, exerciseId: a.id, position: 0 },
      ],
    });
    const cat = await prisma.activityCategory.create({ data: { slug: "gym", name: "Gym", usesExercises: true } });
    const [w1, w2, w3, w4] = await Promise.all(
      [0, 1, 2, 3].map((i) =>
        prisma.activity.create({ data: { userId: ana.id, activityCategoryId: cat.id, startedAt: new Date(2026, 10, 1 + i), durationMinutes: 30 } })
      )
    );
    // w1 usa las dos variantes (cuenta una vez); w2 usa una.
    await prisma.activityExercise.createMany({
      data: [
        { activityId: w1.id, exerciseId: a.id, position: 0 },
        { activityId: w1.id, exerciseId: b.id, position: 1 },
        { activityId: w2.id, exerciseId: a.id, position: 0 },
        { activityId: w3.id, exerciseId: a.id, position: 0 },
        { activityId: w4.id, exerciseId: b.id, position: 0 },
      ],
    });

    const groups = await loadCurationGroups();
    expect(groups.map((g) => g.members.map((m) => m.name).sort())).toEqual([["Remo Hammer", "remo hamer"], ["Sentadilla búlgara"]]);
    expect(groups[0].usage).toEqual({ users: 2, routines: 3, workouts: 4 });
    expect(groups[0].aiCount).toBe(1);
    expect(groups[0].hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("nombra a quien lo creó con personName: cuenta eliminada o sin nombre", async () => {
    const gone = await prisma.user.create({ data: { email: "gone@x.test", passwordHash: "x", name: null, isActive: false, deletedAt: new Date("2026-12-28T12:00:00Z") } });
    const nameless = await prisma.user.create({ data: { email: "nameless@x.test", passwordHash: "x", name: null } });
    await prisma.exercise.create({ data: { slug: "a", name: "Remo Hammer", createdByUserId: gone.id } });
    await prisma.exercise.create({ data: { slug: "b", name: "Sentadilla búlgara", createdByUserId: nameless.id } });
    const creators = (await loadCurationGroups()).flatMap((g) => g.creators);
    expect(creators).toHaveLength(2);
    expect(creators).toEqual(expect.arrayContaining([
      { id: gone.id, name: "Cuenta eliminada" },
      { id: nameless.id, name: "Usuario" },
    ]));
  });
});
