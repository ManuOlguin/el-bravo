/**
 * Seed determinista de los E2E (W3 Task 1). Corre con tsx contra la DB de E2E (`E2E_DATABASE_URL`, ver
 * `e2e/env.ts`), DESPUÉS de `prisma migrate deploy` y del seed base (`npm run seed`).
 *
 *   DATABASE_URL=<db e2e> npx tsx e2e/fixtures/seed-e2e.ts
 *
 * - Usuarios con contraseñas de test generadas al azar en cada corrida, guardadas en
 *   `e2e/.auth/credentials.json` (ignorado por git). Cada spec usa sus propios usuarios para no
 *   pisarse con los demás.
 * - "Bravos E2E": grupo con una temporada activa (empezó el lunes de hace 2 semanas) y entrenamientos
 *   de Ana/Beto/Caro en las semanas pasadas, para que home, grupo, perfil y stats tengan datos.
 *   También una temporada anterior, cerrada y publicada, que ganó Caro (`bravos.publishedSeasonId`).
 * - "Temporadas E2E": grupo sin temporadas ni entrenamientos (Sara admin, Nico miembro): el spec de
 *   temporadas crea la suya y verifica los puntos exactos.
 * - Flor: sin grupos; sus entrenamientos los escribe cada spec de Stats (`stats-weeks.ts`).
 * - "Social E2E": grupo sin entrenamientos (para "fue el primero en arrancar la semana").
 * - Iris: sin grupos ni entrenamientos, con su objetivo en el historial.
 * - Una rutina para Ana.
 * - Wanda, Walter y Wilma (WF-2): entrenar, pausar, copiar rutinas y notas. Nadie más los usa.
 * - Una rutina PRIVADA de Vale con un ejercicio propio (el E2E de rutinas públicas la publica y Juli la copia).
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const TZ = "America/Argentina/Buenos_Aires";

export const E2E_USERS = {
  ana: "Ana E2E",
  beto: "Beto E2E",
  caro: "Caro E2E",
  flor: "Flor E2E",
  lucas: "Lucas E2E",
  rita: "Rita E2E",
  sofi: "Sofi E2E",
  tomi: "Tomi E2E",
  olga: "Olga E2E",
  sara: "Sara E2E",
  nico: "Nico E2E",
  vale: "Vale E2E",
  juli: "Juli E2E",
  lock: "Lock E2E",
  pass: "Pass E2E",
  iris: "Iris E2E",
  wanda: "Wanda E2E",
  walter: "Walter E2E",
  wilma: "Wilma E2E",
} as const;
export type E2EUserKey = keyof typeof E2E_USERS;

export type E2ECredentials = {
  users: Record<E2EUserKey, { id: string; email: string; name: string; password: string }>;
  groups: {
    bravos: { id: string; seasonId: string; publishedSeasonId: string };
    temporadas: { id: string };
    social: { id: string };
  };
  routines: { anaPush: string; valeBack: string; wandaPush: string; walterPull: string; wilmaCore: string };
};

async function main() {
  const { prisma } = await import("@/src/lib/db");
  const { hashPassword } = await import("@/src/server/account/passwords");
  const { finalizeSeason, recomputeSeason } = await import("@/src/server/scoring/recompute");
  const { recomputeUserBadges } = await import("@/src/server/badges");
  const { GOAL_EPOCH } = await import("@/src/server/stats/goal");
  const { addDays, addWeeks, localDateOf, localDateToDbDate, weekKeyOfLocalDate, zonedToUtc } = await import("@/src/lib/time");

  const dbName = new URL(process.env.DATABASE_URL ?? "mysql://x/none").pathname.slice(1);
  if (!dbName.endsWith("_e2e")) throw new Error(`seed-e2e solo corre contra una DB *_e2e (DATABASE_URL apunta a ${dbName})`);

  const users = {} as E2ECredentials["users"];
  for (const [key, name] of Object.entries(E2E_USERS) as [E2EUserKey, string][]) {
    const password = `e2e-${randomBytes(9).toString("base64url")}`;
    const email = `${key}@e2e.test`;
    const u = await prisma.user.create({
      data: { email, name, passwordHash: await hashPassword(password), timezone: TZ, weeklyGoal: 3, weeklyGoals: { create: { effectiveFrom: GOAL_EPOCH, goal: 3 } } },
      select: { id: true },
    });
    users[key] = { id: u.id, email, name, password };
  }

  // La migración las crea apagadas y la siembra no las prende (en producción lo hace `add-new-categories`).
  await prisma.activityCategory.updateMany({ where: { slug: { in: ["football", "other"] } }, data: { isActive: true } });
  const categories = await prisma.activityCategory.findMany({ where: { isActive: true }, select: { id: true, slug: true } });
  const cat = (slug: string) => {
    const c = categories.find((x) => x.slug === slug);
    if (!c) throw new Error(`Falta la categoría ${slug} (¿corriste npm run seed?)`);
    return c.id;
  };

  const today = localDateOf(new Date(), TZ);
  const thisWeek = weekKeyOfLocalDate(today);
  const seasonStart = addWeeks(thisWeek, -2);

  const member = (userId: string, role: "admin" | "member") => ({ userId, role, status: "accepted" as const, acceptedAt: new Date() });

  // --- Bravos E2E: temporada activa con datos ---
  const bravos = await prisma.group.create({
    data: {
      name: "Bravos E2E",
      description: "Grupo de los E2E.",
      timezone: TZ,
      createdBy: users.ana.id,
      ownerId: users.ana.id,
      members: {
        create: [member(users.ana.id, "admin"), member(users.beto.id, "member"), member(users.caro.id, "member"), member(users.lucas.id, "member")],
      },
    },
  });
  const season = await prisma.season.create({
    data: {
      groupId: bravos.id,
      name: "Temporada E2E",
      startDate: localDateToDbDate(seasonStart),
      endDate: localDateToDbDate(addDays(seasonStart, 55)),
      weeklyGoal: 3,
      resultsReveal: "auto",
      createdBy: users.ana.id,
      categories: { create: categories.map((c) => ({ activityCategoryId: c.id, weight: 1 })) },
      awards: { create: [{ awardType: "most_days", bonusPoints: 0 }, { awardType: "best_streak", bonusPoints: 10 }] },
      members: { create: [users.ana.id, users.beto.id, users.caro.id, users.lucas.id].map((userId) => ({ userId })) },
    },
  });

  // Entrenamientos solo en las 2 semanas pasadas (la semana en curso queda libre para los specs).
  const plan: [user: E2EUserKey, week: number, day: number, time: string, minutes: number, slug: string][] = [
    ["ana", 0, 0, "07:30", 45, "strength"],
    ["ana", 0, 2, "19:00", 60, "running"],
    ["ana", 0, 4, "07:30", 30, "strength"],
    ["ana", 1, 0, "07:30", 45, "strength"],
    ["ana", 1, 3, "19:00", 40, "running"],
    ["beto", 0, 1, "18:00", 120, "cycling"],
    ["beto", 1, 5, "10:00", 90, "strength"],
    ["caro", 0, 0, "08:00", 30, "yoga_pilates"],
    ["caro", 1, 2, "08:00", 45, "hiit_functional"],
  ];
  for (const [u, w, d, time, minutes, slug] of plan) {
    await prisma.activity.create({
      data: {
        userId: users[u].id,
        activityCategoryId: cat(slug),
        startedAt: zonedToUtc(addDays(addWeeks(seasonStart, w), d), time, TZ),
        durationMinutes: minutes,
      },
    });
  }
  await recomputeSeason(season.id);

  // Temporada anterior del mismo grupo, cerrada y con los resultados publicados.
  const pastStart = addWeeks(seasonStart, -6);
  const pastEnd = addDays(pastStart, 27);
  const past = await prisma.season.create({
    data: {
      groupId: bravos.id,
      name: "Temporada anterior E2E",
      startDate: localDateToDbDate(pastStart),
      endDate: localDateToDbDate(pastEnd),
      weeklyGoal: 3,
      resultsReveal: "auto",
      createdBy: users.ana.id,
      categories: { create: categories.map((c) => ({ activityCategoryId: c.id, weight: 1 })) },
      awards: { create: [{ awardType: "most_days", bonusPoints: 10 }] },
      members: { create: [users.ana.id, users.beto.id, users.caro.id, users.lucas.id].map((userId) => ({ userId })) },
    },
  });
  const pastPlan: [user: E2EUserKey, days: number][] = [["caro", 4], ["beto", 2], ["lucas", 1]];
  for (const [u, days] of pastPlan) {
    for (let d = 0; d < days; d++) {
      await prisma.activity.create({
        data: { userId: users[u].id, activityCategoryId: cat("running"), startedAt: zonedToUtc(addDays(pastStart, d), "18:00", TZ), durationMinutes: 45 },
      });
    }
  }
  await finalizeSeason(past.id, { publish: true, now: zonedToUtc(addDays(pastEnd, 1), "09:00", TZ) });
  for (const u of ["ana", "beto", "caro", "lucas"] as const) await recomputeUserBadges(users[u].id);

  // Ana y Beto se siguen (amigos).
  await prisma.follow.createMany({
    data: [
      { followerId: users.ana.id, followingId: users.beto.id },
      { followerId: users.beto.id, followingId: users.ana.id },
    ],
  });

  // --- Temporadas E2E: sin temporadas ---
  const temporadas = await prisma.group.create({
    data: {
      name: "Temporadas E2E",
      timezone: TZ,
      createdBy: users.sara.id,
      ownerId: users.sara.id,
      members: { create: [member(users.sara.id, "admin"), member(users.nico.id, "member")] },
    },
  });

  // --- Social E2E: sin entrenamientos ---
  const social = await prisma.group.create({
    data: {
      name: "Social E2E",
      timezone: TZ,
      createdBy: users.sofi.id,
      ownerId: users.sofi.id,
      members: { create: [member(users.sofi.id, "admin"), member(users.tomi.id, "member")] },
    },
  });

  // --- Rutina de Ana ---
  const bench = await prisma.exercise.findFirstOrThrow({ where: { name: "Press de Banca" }, select: { id: true } });
  const squat = await prisma.exercise.findFirstOrThrow({ where: { name: "Sentadillas" }, select: { id: true } });
  const routine = await prisma.routine.create({
    data: {
      name: "Empuje E2E",
      userId: users.ana.id,
      exercises: {
        create: [
          {
            exerciseId: bench.id,
            position: 0,
            restSeconds: 90,
            sets: { create: [0, 1, 2].map((position) => ({ position, targetReps: 8, targetWeightKg: 60 })) },
          },
          {
            exerciseId: squat.id,
            position: 1,
            restSeconds: 120,
            sets: { create: [0, 1].map((position) => ({ position, targetReps: 10, targetWeightKg: 80 })) },
          },
        ],
      },
    },
  });

  // --- Rutina de Vale (fase 2): arranca PRIVADA, con un ejercicio propio; el E2E la hace pública y Juli la copia ---
  const espalda = await prisma.muscle.findUniqueOrThrow({ where: { slug: "espalda" }, select: { id: true } });
  const valeRow = await prisma.exercise.create({
    data: {
      slug: "remo-vale-e2e",
      name: "Remo Vale E2E",
      equipment: "machine",
      createdByUserId: users.vale.id,
      muscles: { create: [{ muscleId: espalda.id, percentage: 100 }] },
    },
    select: { id: true },
  });
  const valeBack = await prisma.routine.create({
    data: {
      name: "Espalda de Vale",
      userId: users.vale.id,
      exercises: {
        create: [
          { exerciseId: bench.id, position: 0, restSeconds: 90, sets: { create: [0, 1, 2].map((position) => ({ position, targetReps: 8, targetWeightKg: 60 })) } },
          { exerciseId: valeRow.id, position: 1, sets: { create: [0, 1].map((position) => ({ position, targetReps: 12 })) } },
        ],
      },
    },
    select: { id: true },
  });

  // --- WF-2: Wanda entrena; sigue a Walter y Walter a ella (se ven los entrenamientos). Wilma no tiene relación con nadie. ---
  const wfSets = (n: number, reps: number, kg: number) => ({ create: Array.from({ length: n }, (_, position) => ({ position, targetReps: reps, targetWeightKg: kg })) });
  const wandaPush = await prisma.routine.create({
    data: {
      name: "Empuje WF2",
      userId: users.wanda.id,
      exercises: {
        create: [
          { exerciseId: bench.id, position: 0, restSeconds: 90, sets: wfSets(3, 8, 60) },
          { exerciseId: squat.id, position: 1, restSeconds: 120, sets: wfSets(2, 10, 80) },
        ],
      },
    },
    select: { id: true },
  });
  const walterPull = await prisma.routine.create({
    data: { name: "Tirón de Walter", userId: users.walter.id, visibility: "public", exercises: { create: [{ exerciseId: bench.id, position: 0, restSeconds: 90, sets: wfSets(3, 8, 60) }] } },
    select: { id: true },
  });
  const wilmaCore = await prisma.routine.create({
    data: { name: "Core de Wilma", userId: users.wilma.id, visibility: "public", exercises: { create: [{ exerciseId: squat.id, position: 0, sets: wfSets(2, 12, 40) }] } },
    select: { id: true },
  });
  await prisma.follow.createMany({
    data: [
      { followerId: users.wanda.id, followingId: users.walter.id },
      { followerId: users.walter.id, followingId: users.wanda.id },
    ],
  });

  const creds: E2ECredentials = {
    users,
    groups: { bravos: { id: bravos.id, seasonId: season.id, publishedSeasonId: past.id }, temporadas: { id: temporadas.id }, social: { id: social.id } },
    routines: { anaPush: routine.id, valeBack: valeBack.id, wandaPush: wandaPush.id, walterPull: walterPull.id, wilmaCore: wilmaCore.id },
  };
  const out = path.join(__dirname, "..", ".auth", "credentials.json");
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify(creds, null, 2) + "\n", { mode: 0o600 });
  console.log(`seed-e2e OK: ${Object.keys(users).length} usuarios, 3 grupos, temporada ${season.id} → ${out}`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
