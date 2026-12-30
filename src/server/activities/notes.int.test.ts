import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { workout, workoutFixtures } from "@/tests/setup/workouts";

vi.mock("server-only", () => ({}));

import { finishedInput } from "@/src/features/workout/finish-live";
import { draftFromActivity, newDraft, toActivityInput, type WorkoutDraft } from "@/src/features/workout/state";
import { getWorkoutDetail } from "@/src/features/workout/server/queries";
import { saveWorkoutNotes } from "./notes";
import { createActivity, getActivityForEdit, updateActivity } from "./service";

beforeEach(resetDb);

describe("la nota para los amigos", () => {
  it("se guarda al crear, junto a la privada, y el detalle trae las dos", async () => {
    const { user, cat } = await workoutFixtures();
    const { activityId } = await createActivity(user.id, workout(cat.id, null, [], { notes: "me dolió el hombro", publicNote: "  Récord en banca  " }));
    expect(await getWorkoutDetail(activityId)).toMatchObject({ notes: "me dolió el hombro", publicNote: "Récord en banca" });
  });

  it("editar el entrenamiento sin mandarla no la toca; mandarla vacía la borra", async () => {
    const { user, cat } = await workoutFixtures();
    const { activityId } = await createActivity(user.id, workout(cat.id, null, [], { publicNote: "Récord" }));
    await updateActivity(user.id, activityId, workout(cat.id, null, [], { durationMinutes: 55 }));
    expect((await prisma.activity.findUniqueOrThrow({ where: { id: activityId } })).publicNote).toBe("Récord");
    await updateActivity(user.id, activityId, workout(cat.id, null, [], { publicNote: "" }));
    expect((await prisma.activity.findUniqueOrThrow({ where: { id: activityId } })).publicNote).toBeNull();
  });

  it("saveWorkoutNotes cambia solo las notas: ni puntos ni fecha", async () => {
    const { user, cat } = await workoutFixtures();
    const { activityId } = await createActivity(user.id, workout(cat.id, null, []));
    const before = await prisma.activity.findUniqueOrThrow({ where: { id: activityId } });
    await saveWorkoutNotes(user.id, activityId, { publicNote: "Hoy sí", privateNote: "subir 2,5 kg" });
    const after = await prisma.activity.findUniqueOrThrow({ where: { id: activityId } });
    expect(after).toMatchObject({ publicNote: "Hoy sí", notes: "subir 2,5 kg", startedAt: before.startedAt, durationMinutes: before.durationMinutes });
    await saveWorkoutNotes(user.id, activityId, { publicNote: "Hoy sí", privateNote: "subir 2,5 kg" }); // guardar lo mismo no es un error
    await saveWorkoutNotes(user.id, activityId, { publicNote: "", privateNote: null });
    expect(await prisma.activity.findUniqueOrThrow({ where: { id: activityId } })).toMatchObject({ publicNote: null, notes: null });
  });

  it("las notas de otra persona no se pueden cambiar", async () => {
    const { user, other, cat } = await workoutFixtures();
    const { activityId } = await createActivity(user.id, workout(cat.id, null, [], { publicNote: "Mía" }));
    await expect(saveWorkoutNotes(other.id, activityId, { publicNote: "Pisada", privateNote: null })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await prisma.activity.findUniqueOrThrow({ where: { id: activityId } })).publicNote).toBe("Mía");
  });

  it("reenviar el entrenamiento en vivo ya guardado conserva las dos notas que se escribieron después", async () => {
    const { user, cat, bench } = await workoutFixtures();
    const nowMs = Date.UTC(2026, 11, 26, 21);
    const draft: WorkoutDraft = {
      ...newDraft("live", { localDate: "2026-12-26", localTime: "18:00", nowMs }),
      exercises: [{
        key: "e", notes: "", baseNotes: null, routineExerciseId: null, restSeconds: null,
        exercise: { id: bench.id, name: bench.name, tracksWeight: true } as WorkoutDraft["exercises"][number]["exercise"],
        sets: [{ key: "s", kind: "normal", reps: 8, durationSeconds: null, weightKg: 60, drops: [], restSeconds: null, completed: true, completedAt: nowMs, routineSetId: null }],
      }],
    };
    const sent = finishedInput(draft, { categoryId: cat.id, endMs: nowMs + 40 * 60_000, tz: "America/Argentina/Buenos_Aires" });
    const { activityId } = await createActivity(user.id, sent);
    // La respuesta se perdió: el borrador queda en el teléfono y las notas se escriben desde el resumen.
    await saveWorkoutNotes(user.id, activityId, { publicNote: "Hoy sí", privateNote: "subir 2,5 kg" });
    await updateActivity(user.id, activityId, sent);
    expect(await prisma.activity.findUniqueOrThrow({ where: { id: activityId } })).toMatchObject({ publicNote: "Hoy sí", notes: "subir 2,5 kg" });
  });

  it("editar a mano con la nota privada vacía la borra", async () => {
    const { user, cat } = await workoutFixtures();
    const { activityId } = await createActivity(user.id, workout(cat.id, null, [], { notes: "me dolió el hombro" }));
    const draft = draftFromActivity(await getActivityForEdit(user.id, activityId), new Map());
    await updateActivity(user.id, activityId, toActivityInput({ ...draft, notes: "  " }));
    expect((await prisma.activity.findUniqueOrThrow({ where: { id: activityId } })).notes).toBeNull();
  });
});
