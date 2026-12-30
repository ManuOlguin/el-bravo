import { afterEach, describe, it, expect, beforeEach, vi } from "vitest";
import { resetDb, prisma } from "@/tests/setup/db";
import { localDateToDbDate } from "@/src/lib/time";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const TZ = "America/Argentina/Buenos_Aires";
const session = vi.hoisted(() => ({ user: null as null | { id: string; email: string; name: string | null; photoUrl: string | null; timezone: string } }));
vi.mock("@/src/server/auth/dal", async () => {
  const { AuthError } = await import("@/src/server/auth/errors");
  const requireUser = async () => {
    if (!session.user) throw new AuthError("UNAUTHENTICATED");
    return session.user;
  };
  return { AuthError, getSession: async () => session.user, requireUser, requirePageUser: requireUser };
});

import { revalidatePath } from "next/cache";
import {
  createActivityAction,
  deleteActivityAction,
  getLastPerformanceAction,
  listActivityCategoriesAction,
  updateActivityAction,
} from "./activities";
import type { ActivityInput } from "@/src/schemas/workout";

const as = (u: { id: string; email: string; name: string | null }) => {
  session.user = { id: u.id, email: u.email, name: u.name, photoUrl: null, timezone: TZ };
};

async function setup() {
  const user = await prisma.user.create({ data: { email: "a@a.com", passwordHash: "x", name: "A" } });
  const other = await prisma.user.create({ data: { email: "b@b.com", passwordHash: "x", name: "B" } });
  const strength = await prisma.activityCategory.create({ data: { slug: "strength", name: "Fuerza", sortOrder: 1, usesExercises: true } });
  const running = await prisma.activityCategory.create({ data: { slug: "running", name: "Running", sortOrder: 2 } });
  const bench = await prisma.exercise.create({ data: { slug: "press-banca", name: "Press banca" } });
  const group = await prisma.group.create({ data: { name: "Los Bravos", timezone: TZ, members: { create: [{ userId: user.id, role: "admin" }] } } });
  // En juego el 15 de septiembre, que es "hoy" en estos tests.
  const season = await prisma.season.create({
    data: {
      groupId: group.id, name: "Primavera", startDate: localDateToDbDate("2026-09-07"), endDate: localDateToDbDate("2026-09-27"),
      members: { create: [{ userId: user.id }] },
      categories: { create: [{ activityCategoryId: strength.id, weight: 1 }, { activityCategoryId: running.id, weight: 1 }] },
    },
  });
  return { user, other, strength, running, bench, group, season };
}

const input = (catId: string, o: Partial<ActivityInput> = {}): ActivityInput => ({
  clientRequestId: `req-${Math.random().toString(36).slice(2)}`,
  activityCategoryId: catId,
  localDate: "2026-09-08",
  localTime: "07:00",
  durationMinutes: 40,
  notes: null,
  routineId: null,
  exercises: [],
  ...o,
});

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-09-15T15:00:00Z") });
  await resetDb();
  session.user = null;
  vi.mocked(revalidatePath).mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createActivityAction", () => {
  it("exige sesión", async () => {
    const { running } = await setup();
    const r = await createActivityAction(input(running.id));
    expect(r).toEqual({ ok: false, error: "Tenés que iniciar sesión." });
  });

  it("'Otra' sin nombre: error en el campo, y no guarda", async () => {
    const { user } = await setup();
    as(user);
    const other = await prisma.activityCategory.create({ data: { slug: "other", name: "Otra", sortOrder: 21 } });
    const expected = { ok: false, error: "Escribí qué hiciste.", fieldErrors: { customCategoryName: ["Escribí qué hiciste."] } };
    expect(await createActivityAction(input(other.id))).toEqual(expected);
    expect(await prisma.activity.count()).toBe(0);
    const saved = await createActivityAction(input(other.id, { customCategoryName: "Pádel" }));
    if (!saved.ok) throw new Error(saved.error);
    expect(await updateActivityAction(saved.data.activityId, input(other.id))).toEqual(expected);
  });

  it("crea, devuelve puntos por temporada y revalida", async () => {
    const { user, running, group, season } = await setup();
    as(user);
    const r = await createActivityAction(input(running.id));
    if (!r.ok) throw new Error(r.error);
    expect(r.data.replayed).toBe(false);
    expect(r.data.sharedDaySeasonIds).toEqual([]);
    expect(r.data.effects.scoring).toEqual([
      expect.objectContaining({ seasonId: season.id, seasonName: "Primavera", groupName: "Los Bravos", activityPoints: 22, totalBefore: 0, totalAfter: 22 }),
    ]);
    expect(revalidatePath).toHaveBeenCalledWith("/home");
    expect(revalidatePath).toHaveBeenCalledWith(`/group/${group.id}`);
  });

  it("una segunda actividad el mismo día suma el marginal (40 → 70 min = +5)", async () => {
    const { user, running, strength } = await setup();
    as(user);
    await createActivityAction(input(running.id));
    const r = await createActivityAction(input(strength.id, { localTime: "19:00", durationMinutes: 30 }));
    if (!r.ok) throw new Error(r.error);
    expect(r.data.effects.scoring[0]).toMatchObject({ activityPoints: 5, totalBefore: 22, totalAfter: 27 });
    expect(r.data.sharedDaySeasonIds).toEqual([r.data.effects.scoring[0].seasonId]);
  });

  it("un reintento con el mismo clientRequestId no duplica y devuelve los puntos actuales", async () => {
    const { user, running } = await setup();
    as(user);
    const body = input(running.id, { clientRequestId: "retry-1" });
    const a = await createActivityAction(body);
    const b = await createActivityAction(body);
    if (!a.ok || !b.ok) throw new Error("falló");
    expect(b.data.activityId).toBe(a.data.activityId);
    expect(b.data.replayed).toBe(true);
    expect(b.data.effects.scoring[0]).toMatchObject({ activityPoints: 22, totalAfter: 22 });
    expect(await prisma.activity.count()).toBe(1);
  });

  it("valida con mensajes en español por campo", async () => {
    const { user, strength, bench } = await setup();
    as(user);
    const r = await createActivityAction(
      input(strength.id, { durationMinutes: 0, exercises: [{ exerciseId: bench.id, notes: null, sets: [{ kind: "normal", reps: null, durationSeconds: null, weightKg: 40, restSeconds: null, completed: true }] }] })
    );
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.fieldErrors?.durationMinutes).toEqual(["La duración mínima es 1 minuto"]);
    expect(r.fieldErrors?.["exercises.0.sets.0.reps"]).toEqual(["Cada serie necesita repeticiones o tiempo"]);
  });

  it("una categoría inexistente devuelve un error entendible", async () => {
    const { user } = await setup();
    as(user);
    const r = await createActivityAction(input("no-existe"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/ya no existe/);
  });

  it("un ejercicio que ya no existe (borrador con un propio que la curaduría fusionó) devuelve un error entendible", async () => {
    const { user, strength } = await setup();
    const gone = await prisma.exercise.create({ data: { slug: "remo-hammer-x1", name: "Remo Hammer", createdByUserId: user.id } });
    await prisma.exercise.delete({ where: { id: gone.id } });
    as(user);
    const set = { kind: "normal" as const, reps: 10, durationSeconds: null, weightKg: 40, restSeconds: null, completed: true };
    const r = await createActivityAction(input(strength.id, { exercises: [{ exerciseId: gone.id, notes: null, sets: [set] }] }));
    expect(r).toEqual({ ok: false, error: "Algún dato del entrenamiento ya no existe (tipo de actividad o ejercicio). Recargá y probá de nuevo." });
    expect(await prisma.activity.count()).toBe(0);
  });
});

describe("con la rutina borrada", () => {
  it("guarda, avisa y suma lo mismo que sin rutina; una ajena sigue siendo error", async () => {
    const { user, other, running } = await setup();
    as(user);
    const plain = await createActivityAction(input(running.id));
    if (!plain.ok) throw new Error(plain.error);
    expect(plain.data.routineGone).toBe(false);
    await deleteActivityAction(plain.data.activityId);
    const gone = await createActivityAction(input(running.id, { routineId: "ya-no-existe" }));
    if (!gone.ok) throw new Error(gone.error);
    expect(gone.data.routineGone).toBe(true);
    const points = (r: typeof plain) => r.data.effects.scoring.map((x) => [x.seasonId, x.activityPoints, x.totalBefore, x.totalAfter]);
    expect(points(gone)).toEqual(points(plain));

    const theirs = await prisma.routine.create({ data: { name: "R", userId: other.id } });
    expect(await createActivityAction(input(running.id, { routineId: theirs.id }))).toMatchObject({ ok: false });
    expect(await prisma.activity.count()).toBe(1);
  });
});

describe("updateActivityAction / deleteActivityAction", () => {
  it("editar pasando a otro día recalcula los puntos", async () => {
    const { user, running } = await setup();
    as(user);
    const a = await createActivityAction(input(running.id));
    const b = await createActivityAction(input(running.id, { localTime: "19:00", durationMinutes: 30 }));
    if (!a.ok || !b.ok) throw new Error("falló");
    const r = await updateActivityAction(b.data.activityId, input(running.id, { localDate: "2026-09-09", localTime: "19:00", durationMinutes: 30 }));
    if (!r.ok) throw new Error(r.error);
    // Día propio de 30 min = 20 pts (antes era el marginal de +5).
    expect(r.data.effects.scoring[0]).toMatchObject({ activityPoints: 20, totalBefore: 27, totalAfter: 42 });
  });

  it("otro usuario no puede editar ni borrar", async () => {
    const { user, other, running } = await setup();
    as(user);
    const a = await createActivityAction(input(running.id));
    if (!a.ok) throw new Error(a.error);
    as(other);
    expect(await updateActivityAction(a.data.activityId, input(running.id))).toEqual({ ok: false, error: "No encontramos lo que buscabas." });
    expect(await deleteActivityAction(a.data.activityId)).toEqual({ ok: false, error: "No encontramos lo que buscabas." });
    expect(await prisma.activity.count()).toBe(1);
  });

  it("borrar baja los puntos", async () => {
    const { user, running } = await setup();
    as(user);
    const a = await createActivityAction(input(running.id));
    if (!a.ok) throw new Error(a.error);
    const r = await deleteActivityAction(a.data.activityId);
    if (!r.ok) throw new Error(r.error);
    expect(r.data.effects.scoring[0]).toMatchObject({ totalBefore: 22, totalAfter: 0 });
    expect(await prisma.activity.count()).toBe(0);
  });
});

describe("lecturas", () => {
  it("lista categorías con las más usadas primero", async () => {
    const { user, running } = await setup();
    as(user);
    await createActivityAction(input(running.id));
    const r = await listActivityCategoriesAction();
    if (!r.ok) throw new Error(r.error);
    expect(r.data.map((c) => c.slug)).toEqual(["running", "strength"]);
    expect(r.data[1]).toMatchObject({ usesExercises: true, name: "Fuerza" });
  });

  it("devuelve las series de la última vez por ejercicio", async () => {
    const { user, strength, bench } = await setup();
    as(user);
    const set = (reps: number, weightKg: number) => ({ kind: "normal" as const, reps, durationSeconds: null, weightKg, restSeconds: null, completed: true });
    await createActivityAction(input(strength.id, { localDate: "2026-09-08", exercises: [{ exerciseId: bench.id, notes: null, sets: [set(10, 40)] }] }));
    const last = await createActivityAction(input(strength.id, { localDate: "2026-09-10", exercises: [{ exerciseId: bench.id, notes: null, sets: [set(10, 45), set(8, 50)] }] }));
    if (!last.ok) throw new Error(last.error);
    const r = await getLastPerformanceAction([bench.id, "otro"]);
    if (!r.ok) throw new Error(r.error);
    expect(r.data[bench.id].map((s) => [s.reps, s.weightKg])).toEqual([[10, 45], [8, 50]]);
    expect(r.data.otro).toBeUndefined();
    const excluding = await getLastPerformanceAction([bench.id], last.data.activityId);
    if (!excluding.ok) throw new Error(excluding.error);
    expect(excluding.data[bench.id].map((s) => s.weightKg)).toEqual([40]);
  });
});

describe("createActivityAction: festejo", () => {
  const set = (reps: number, weightKg: number) => ({ kind: "normal" as const, reps, durationSeconds: null, weightKg, restSeconds: null, completed: true });

  it("devuelve número de entrenamiento, récords contra el historial y semana solo si es la actual", async () => {
    const { user, strength, bench } = await setup();
    as(user);
    const first = await createActivityAction(input(strength.id, { localDate: "2026-09-08", exercises: [{ exerciseId: bench.id, notes: null, sets: [set(10, 40)] }] }));
    if (!first.ok) throw new Error(first.error);
    // Primer entrenamiento con el ejercicio: no hay récord (no hay con qué comparar).
    expect(first.data.celebration).toMatchObject({ workoutNumber: 1, records: [], week: null });

    const second = await createActivityAction(
      input(strength.id, { localDate: "2026-09-10", exercises: [{ exerciseId: bench.id, notes: null, sets: [set(10, 45), set(5, 50)] }] })
    );
    if (!second.ok) throw new Error(second.error);
    expect(second.data.celebration).toMatchObject({
      workoutNumber: 2,
      records: [{ exerciseId: bench.id, exerciseName: "Press banca", weightKg: 50, reps: 5, previousKg: 40 }],
      week: null, // septiembre no es la semana en curso
    });
  });

  it("el récord es el mejor peso del ejercicio, también si salió en el calentamiento", async () => {
    const { user, strength, bench } = await setup();
    as(user);
    const train = async (localDate: string, ...sets: (Omit<ReturnType<typeof set>, "kind"> & { kind: "normal" | "warmup" })[]) => {
      const r = await createActivityAction(input(strength.id, { localDate, exercises: [{ exerciseId: bench.id, notes: null, sets }] }));
      if (!r.ok) throw new Error(r.error);
      return r.data.celebration?.records;
    };
    await train("2026-09-08", set(10, 40));
    expect(await train("2026-09-10", { ...set(3, 60), kind: "warmup" }, set(10, 45))).toMatchObject([{ exerciseId: bench.id, weightKg: 60, reps: 3, previousKg: 40 }]);
    // Y desde ahí es la marca a superar.
    expect(await train("2026-09-12", set(5, 50))).toEqual([]);
    // Sin completar no cuenta.
    expect(await train("2026-09-14", { ...set(3, 80), kind: "warmup", completed: false }, set(5, 50))).toEqual([]);
  });

  it("semana en curso: cuenta los entrenamientos y marca cuándo se cumple el objetivo", async () => {
    const { user, running } = await setup();
    await prisma.user.update({ where: { id: user.id }, data: { weeklyGoal: 2 } });
    as(user);
    const today = new Date().toLocaleDateString("en-CA", { timeZone: TZ });
    const a = await createActivityAction(input(running.id, { localDate: today, localTime: "00:01" }));
    const b = await createActivityAction(input(running.id, { localDate: today, localTime: "00:02" }));
    if (!a.ok || !b.ok) throw new Error("no se guardó");
    expect(a.data.celebration?.week).toMatchObject({ done: 1, goal: 2, justMet: false });
    expect(b.data.celebration?.week).toMatchObject({ done: 2, goal: 2, justMet: true });
  });

  it("un reintento (mismo clientRequestId) no festeja", async () => {
    const { user, running } = await setup();
    as(user);
    const body = input(running.id);
    await createActivityAction(body);
    const again = await createActivityAction(body);
    if (!again.ok) throw new Error(again.error);
    expect(again.data.replayed).toBe(true);
    expect(again.data.celebration).toBeNull();
  });

  it("subir de puesto: devuelve a quién pasó", async () => {
    const { user, other, running, group, season } = await setup();
    await prisma.groupMember.create({ data: { groupId: group.id, userId: other.id, role: "member" } });
    await prisma.seasonMember.create({ data: { seasonId: season.id, userId: other.id } });
    as(other);
    await createActivityAction(input(running.id, { localDate: "2026-09-08", durationMinutes: 60 }));
    as(user);
    await createActivityAction(input(running.id, { localDate: "2026-09-08", durationMinutes: 30 }));
    const r = await createActivityAction(input(running.id, { localDate: "2026-09-09", durationMinutes: 30 }));
    if (!r.ok) throw new Error(r.error);
    expect(r.data.effects.scoring[0]).toMatchObject({ rankBefore: 2, rankAfter: 1 });
    expect(r.data.celebration?.standings).toEqual([
      {
        seasonId: season.id,
        meId: user.id,
        weeklyGoal: season.weeklyGoal,
        rows: [
          expect.objectContaining({ userId: user.id, rank: 1, who: expect.objectContaining({ name: "A", you: true }) }),
          expect.objectContaining({ userId: other.id, rank: 2, who: expect.objectContaining({ name: "B" }) }),
        ],
        rivals: [{ who: expect.objectContaining({ name: "B" }), points: expect.any(Number) }],
        passed: ["B"],
        ahead: null,
        place: null,
      },
    ]);
  });

  it("terminada sin publicar: se festeja lo que sumó, sin total ni puesto", async () => {
    const { user, running } = await setup();
    vi.setSystemTime(new Date("2026-10-02T15:00:00Z"));
    as(user);
    await createActivityAction(input(running.id));
    const r = await createActivityAction(input(running.id, { localDate: "2026-09-09" }));
    if (!r.ok) throw new Error(r.error);
    expect(r.data.effects.scoring[0]).toMatchObject({ totalBefore: 0, totalAfter: 22, rankBefore: null, rankAfter: 0 });
    expect(r.data.celebration?.standings[0]).toMatchObject({ rows: [], place: null });
  });
});
