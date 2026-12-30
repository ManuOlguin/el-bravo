import type { PointsVisibility } from "@prisma/client";
import { localDateToDbDate, zonedToUtc } from "@/src/lib/time";
import { prisma } from "./db";

export const TZ = "America/Argentina/Buenos_Aires";
/** Miércoles de la segunda semana. */
export const NOW = new Date("2026-11-11T15:00:00Z");
/** El cron de la madrugada siguiente al último día. */
export const CLOSED = new Date("2026-11-30T03:15:00Z");
/** Ese mismo lunes a la mañana, cuando sale el correo semanal. */
export const AFTER = new Date("2026-11-30T12:30:00Z");

/** Números que no aparecen en ningún otro lado: si uno está en una respuesta, viajó. */
export const POINTS = { flor: 81113, nacho: 72227, fede: 63331, maca: 54449, juli: 45553, leo: 36661 } as const;
export const MACA_ACTIVITY_POINTS = 49991;
/** Lo que le dio a Maca cumplir la semana con ese entrenamiento. */
export const MACA_WEEK_POINTS = 28837;
export const AWARD_VALUE = 91117;
export type BlindName = keyof typeof POINTS;

export type Moment = "live" | "ended" | "closed" | "opened" | "published";
/** En juego; terminó y el cron no pasó; cerrada; abierta por una admin; publicada. */
export const MOMENTS: Moment[] = ["live", "ended", "closed", "opened", "published"];
export const momentNow = (m: Moment) => (m === "live" ? NOW : AFTER);

/**
 * Flor (dueña y admin) 1.ª, Nacho 2.º, Fede 3.º, Maca 4.ª. Juli se fue del grupo: su foto quedó en la tabla.
 * Leo está descalificado: sigue en el grupo y sus puntos no los ve nadie. Maca entró al grupo hace una hora.
 * `outsider` sigue a Maca y no es de ningún grupo.
 * Quien mira casi siempre es Fede. Los puestos y los puntos van a mano: acá no se prueba el motor.
 */
export async function blindSeason(mode: PointsVisibility, moment: Moment = "live") {
  const names = Object.keys(POINTS) as BlindName[];
  const users = {} as Record<BlindName, { id: string; email: string; name: string | null }>;
  for (const n of names) {
    users[n] = await prisma.user.create({
      data: { email: `${n}@t.com`, passwordHash: "x", name: n[0].toUpperCase() + n.slice(1), timezone: TZ },
      select: { id: true, email: true, name: true },
    });
  }
  const outsider = await prisma.user.create({ data: { email: "afuera@t.com", passwordHash: "x", name: "Afuera", timezone: TZ }, select: { id: true, email: true, name: true } });
  await prisma.follow.create({ data: { followerId: outsider.id, followingId: users.maca.id } });
  const gone = (n: BlindName) => (n === "juli" ? { leftAt: NOW } : {});
  const joinedAt = (n: BlindName) => new Date(n === "maca" ? NOW.getTime() - 3_600_000 : "2026-10-01T15:00:00Z");
  const gym = await prisma.activityCategory.create({ data: { slug: "gym", name: "Gimnasio" } });
  const group = await prisma.group.create({
    data: {
      name: "Los Bravos",
      timezone: TZ,
      ownerId: users.flor.id,
      inviteCode: "ABCD2345",
      inviteCodeExpiresAt: new Date("2027-01-01T00:00:00Z"),
      createdAt: new Date("2026-10-01T15:00:00Z"),
      members: { create: names.map((n) => ({ userId: users[n].id, role: n === "flor" ? ("admin" as const) : ("member" as const), joinedAt: joinedAt(n), ...gone(n) })) },
    },
  });
  const opened = moment === "opened";
  const season = await prisma.season.create({
    data: {
      groupId: group.id,
      name: "Verano",
      startDate: localDateToDbDate("2026-11-02"),
      endDate: localDateToDbDate("2026-11-29"),
      weeklyGoal: 3,
      pointsVisibility: mode,
      resultsReveal: "manual",
      finalizedAt: moment === "live" || moment === "ended" ? null : CLOSED,
      resultsPublishedAt: moment === "published" ? AFTER : null,
      resultsOpenedAt: opened ? AFTER : null,
      resultsOpenedById: opened ? users.flor.id : null,
      categories: { create: [{ activityCategoryId: gym.id, weight: 1 }] },
      members: { create: names.map((n) => ({ userId: users[n].id, ...gone(n), ...(n === "leo" ? { disqualifiedAt: NOW } : {}) })) },
    },
  });
  await prisma.seasonStanding.createMany({
    data: names.map((n, i) => ({
      seasonId: season.id,
      userId: users[n].id,
      state: n === "juli" ? ("left" as const) : n === "leo" ? ("disqualified" as const) : ("active" as const),
      rank: i + 1,
      points: POINTS[n],
      daysTrained: 7,
      activities: 7,
      minutes: 400,
      weeksGoalMet: 1,
      currentStreak: 1,
      bestStreak: 1,
    })),
  });
  if (season.finalizedAt) {
    await prisma.seasonAward.create({
      data: { seasonId: season.id, awardType: "most_days", bonusPoints: 10, winners: { create: [{ userId: users.flor.id, value: AWARD_VALUE }] } },
    });
  }
  const activity = await prisma.activity.create({
    data: { userId: users.maca.id, activityCategoryId: gym.id, startedAt: zonedToUtc("2026-11-10", "18:00", TZ), durationMinutes: 45 },
  });
  await prisma.scoreEntry.create({
    data: { seasonId: season.id, userId: users.maca.id, activityId: activity.id, kind: "workout", weekKey: "2026-11-09", points: MACA_ACTIVITY_POINTS, detail: { day: "2026-11-10" } },
  });
  return { users, outsider, gym, group, season, activity };
}

/** Los números de `secrets` que aparecen en una respuesta, estén donde estén. */
export function leaked(payload: unknown, secrets: readonly number[]): number[] {
  const text = JSON.stringify(payload, (_, v: unknown) => (v instanceof Map ? [...v] : v)) ?? "";
  return secrets.filter((n) => new RegExp(`(?<!\\d)${n}(?!\\d)`).test(text));
}

/** De quién se dice el puesto en una respuesta. Un puesto suelto (`myRank`, `rankAfter`) es de quien mira. */
export function rankedIds(payload: unknown, viewerId: string): string[] {
  const found = new Set<string>();
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (v instanceof Map) return [...v.values()].forEach(walk);
    if (!v || typeof v !== "object" || v instanceof Date) return;
    const o = v as Record<string, unknown> & { who?: { id?: string }; user?: { id?: string } };
    if (["rank", "myRank", "rankBefore", "rankAfter"].some((k) => typeof o[k] === "number" && (o[k] as number) > 0)) {
      found.add((o.userId as string | undefined) ?? o.who?.id ?? o.user?.id ?? viewerId);
    }
    Object.values(o).forEach(walk);
  };
  walk(payload);
  return [...found];
}

/** Las tablas que viajan (listas de filas con `who` y `points`), con los nombres en el orden en que salen. */
export function tableOrders(payload: unknown): string[][] {
  const found: string[][] = [];
  const isRow = (v: unknown): v is { who: { name: string } } => !!v && typeof v === "object" && "who" in v && "points" in v;
  const walk = (v: unknown): void => {
    if (Array.isArray(v)) {
      if (v.length > 1 && v.every(isRow)) found.push(v.map((r) => r.who.name));
      return v.forEach(walk);
    }
    if (v && typeof v === "object" && !(v instanceof Date)) Object.values(v).forEach(walk);
  };
  walk(payload);
  return found;
}
