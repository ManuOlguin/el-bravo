import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";

vi.mock("server-only", () => ({}));
vi.mock("@/src/server/media/storage", async () => (await import("./testing/storage-mock")).storageMock);

import { finalizeSeason } from "@/src/server/scoring";
import { purgeActivities, purgeExercises, purgeReports, purgeRoutines } from "./content";
import { addPhoto, makeCategory, makeGroup, makeSeason, makeUser, MONDAY, NOW, train } from "./testing/fixtures";
import { deletedKeys, failing, resetStorageMock } from "./testing/storage-mock";

const FAST = { backoffMs: 0 };

beforeEach(async () => {
  await resetDb();
  resetStorageMock();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("purgeActivities", () => {
  it("borra los entrenamientos con sus archivos y conserva los puntos de una temporada cerrada", async () => {
    const [ana, beto] = [await makeUser("Ana"), await makeUser("Beto")];
    const cat = await makeCategory();
    const group = await makeGroup("G", [beto.id, ana.id]);
    const season = await makeSeason(group.id, cat.id, [ana.id, beto.id], { end: "2026-11-08" });
    const [first] = await train(ana.id, cat.id, MONDAY, 2);
    const [his] = await train(beto.id, cat.id, MONDAY, 1);
    await addPhoto(first.id);
    await finalizeSeason(season.id, { publish: true, now: NOW });
    const mine = { where: { seasonId: season.id, userId: ana.id } };
    const before = await prisma.scoreEntry.findMany({ ...mine, orderBy: { id: "asc" }, select: { id: true, kind: true, weekKey: true, points: true, detail: true } });
    const standing = await prisma.seasonStanding.findFirstOrThrow(mine);

    expect(await purgeActivities(ana.id, FAST)).toEqual({ pending: 0 });

    expect(await prisma.activity.findMany({ select: { id: true } })).toEqual([{ id: his.id }]);
    expect([...deletedKeys].sort()).toEqual([`activities/${first.id}/f-thumb.webp`, `activities/${first.id}/f.webp`]);
    expect(await prisma.scoreEntry.findMany({ ...mine, orderBy: { id: "asc" }, select: { id: true, kind: true, weekKey: true, points: true, detail: true } })).toEqual(before);
    expect(await prisma.seasonStanding.findFirstOrThrow(mine)).toEqual(standing);
    expect(await prisma.scoreEntry.count({ where: { userId: beto.id, activityId: his.id } })).toBe(1);
  });

  it("si un archivo no se puede borrar, queda su fila sin nada personal y otra pasada la termina", async () => {
    const ana = await makeUser("Ana");
    const cat = await makeCategory();
    const [stuck] = await train(ana.id, cat.id, MONDAY, 3);
    const bad = await addPhoto(stuck.id, "mala");
    await addPhoto(stuck.id, "buena");
    const bench = await prisma.exercise.create({ data: { slug: "press", name: "Press" } });
    await prisma.activityExercise.create({ data: { activityId: stuck.id, exerciseId: bench.id, position: 0 } });
    failing.add(bad.storageKey!);
    await prisma.activity.update({ where: { id: stuck.id }, data: { notes: "privada", publicNote: "para mis amigos" } });

    expect(await purgeActivities(ana.id, FAST)).toEqual({ pending: 1 });
    expect(await prisma.activity.findMany({ select: { id: true, notes: true, publicNote: true } })).toEqual([{ id: stuck.id, notes: null, publicNote: null }]);
    expect(await prisma.activityMedia.findMany({ select: { id: true } })).toEqual([{ id: bad.id }]);
    expect(await prisma.activityExercise.count()).toBe(0);

    failing.clear();
    expect(await purgeActivities(ana.id, FAST)).toEqual({ pending: 0 });
    expect(await prisma.activity.count()).toBe(0);
    expect(deletedKeys).toContain(bad.storageKey);
  });

  it("borra más de una tanda", async () => {
    const ana = await makeUser("Ana");
    await train(ana.id, (await makeCategory()).id, "2026-08-01", 60);
    await purgeActivities(ana.id, FAST);
    expect(await prisma.activity.count()).toBe(0);
  });
});

describe("purgeRoutines", () => {
  it("borra las suyas y deja las copias de otros sin su nombre", async () => {
    const [ana, beto] = [await makeUser("Ana"), await makeUser("Beto")];
    const original = await prisma.routine.create({ data: { userId: ana.id, name: "Piernas", visibility: "public" } });
    const copy = await prisma.routine.create({ data: { userId: beto.id, name: "Piernas (copia)", copiedFromRoutineId: original.id, copiedFromUserName: "Ana" } });
    const other = await prisma.routine.create({ data: { userId: beto.id, name: "Espalda", copiedFromUserName: "Caro" } });
    await purgeRoutines(ana.id);
    expect(await prisma.routine.findMany({ orderBy: { name: "asc" }, select: { id: true, copiedFromRoutineId: true, copiedFromUserName: true } })).toEqual([
      { id: other.id, copiedFromRoutineId: null, copiedFromUserName: "Caro" },
      { id: copy.id, copiedFromRoutineId: null, copiedFromUserName: null },
    ]);
  });
});

describe("purgeExercises", () => {
  it("borra los que nadie usa; el que usa otra persona queda y no pasa al catálogo", async () => {
    const [ana, beto] = [await makeUser("Ana"), await makeUser("Beto")];
    const own = (slug: string) => prisma.exercise.create({ data: { slug, name: slug, createdByUserId: ana.id } });
    const [used] = [await own("usado"), await own("libre")];
    const official = await prisma.exercise.create({ data: { slug: "oficial", name: "Oficial" } });
    await prisma.routine.create({ data: { userId: beto.id, name: "R", exercises: { create: [{ exerciseId: used.id, position: 0 }] } } });
    await purgeExercises(ana.id);
    expect(await prisma.exercise.findMany({ orderBy: { slug: "asc" }, select: { id: true, createdByUserId: true } })).toEqual([
      { id: official.id, createdByUserId: null },
      { id: used.id, createdByUserId: ana.id },
    ]);
  });
});

describe("purgeExercises, con un entrenamiento ajeno", () => {
  it("no borra el que usó otra persona al entrenar", async () => {
    const [ana, beto] = [await makeUser("Ana"), await makeUser("Beto")];
    const used = await prisma.exercise.create({ data: { slug: "usado", name: "Usado", createdByUserId: ana.id } });
    const [his] = await train(beto.id, (await makeCategory()).id, MONDAY, 1);
    await prisma.activityExercise.create({ data: { activityId: his.id, exerciseId: used.id, position: 0 } });
    await purgeExercises(ana.id);
    expect(await prisma.exercise.count({ where: { id: used.id } })).toBe(1);
    expect(await prisma.activityExercise.count({ where: { activityId: his.id } })).toBe(1);
  });
});

describe("purgeReports", () => {
  it("no borra la captura de otra persona, y suelta el reporte igual", async () => {
    const [ana, beto] = [await makeUser("Ana"), await makeUser("Beto")];
    await prisma.problemReport.create({ data: { userId: ana.id, text: "No anda", route: "/home", appVersion: "1", userAgent: "x", mediaKey: `reports/${beto.id}/f.webp` } });
    expect(await purgeReports(ana.id, FAST)).toEqual({ pending: 0 });
    expect(deletedKeys).toEqual([]);
    expect(await prisma.problemReport.findFirstOrThrow()).toMatchObject({ userId: null, mediaKey: null });
  });

  it("borra la foto y deja el texto sin quién lo mandó", async () => {
    const ana = await makeUser("Ana");
    const key = `reports/${ana.id}/f.webp`;
    await prisma.problemReport.create({ data: { userId: ana.id, text: "No anda", route: "/home", appVersion: "1", userAgent: "x", mediaKey: key } });
    failing.add(key);
    expect(await purgeReports(ana.id, FAST)).toEqual({ pending: 1 });
    expect(await prisma.problemReport.count({ where: { userId: ana.id } })).toBe(1);
    failing.clear();
    expect(await purgeReports(ana.id, FAST)).toEqual({ pending: 0 });
    expect(await prisma.problemReport.findFirstOrThrow()).toMatchObject({ userId: null, mediaKey: null, text: "No anda" });
  });
});
