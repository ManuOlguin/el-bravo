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
    const routine = await prisma.routine.create({ data: { name: "R", userId: ana.id } });
    await prisma.routineExercise.create({ data: { routineId: routine.id, exerciseId: a.id, position: 0 } });

    const groups = await loadCurationGroups();
    expect(groups.map((g) => g.members.map((m) => m.name).sort())).toEqual([["Remo Hammer", "remo hamer"], ["Sentadilla búlgara"]]);
    expect(groups[0].usage).toEqual({ users: 2, routines: 1, workouts: 0 });
    expect(groups[0].aiCount).toBe(1);
    expect(groups[0].hash).toMatch(/^[0-9a-f]{64}$/);
  });
});
