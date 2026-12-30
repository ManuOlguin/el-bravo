import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { localDateToDbDate, zonedToUtc } from "@/src/lib/time";
import { __clearRateLimits } from "@/src/server/account/rate-limit";

vi.mock("server-only", () => ({}));
import { getPublicGroupPreview, limitedGroupPreview } from "./public-preview";

const TZ = "America/Argentina/Buenos_Aires";
const NOW = zonedToUtc("2026-12-27", "12:00", TZ);

async function seed() {
  const names = ["Flor Rossi", "Nacho Paz", "Fede Sosa", "Maca Luna"];
  const users = [];
  for (const [i, name] of names.entries()) {
    users.push(await prisma.user.create({ data: { email: `u${i}@secret.com`, passwordHash: "x", name, photoUrl: i === 2 ? "https://cdn.x/fede.webp" : null } }));
  }
  const group = await prisma.group.create({
    data: {
      name: "Los Bravos", description: "El último paga el asado.", photoUrl: null, timezone: TZ, ownerId: users[0].id,
      inviteCode: "ABCD2345", inviteCodeExpiresAt: new Date("2027-01-02T00:00:00Z"),
      members: { create: users.map((u, i) => ({ userId: u.id, role: i === 0 ? ("admin" as const) : ("member" as const), joinedAt: new Date(Date.UTC(2026, 0, i + 1)) })) },
    },
  });
  const season = await prisma.season.create({
    data: { groupId: group.id, name: "Verano 26/27", startDate: localDateToDbDate("2026-11-30"), endDate: localDateToDbDate("2027-01-10"), members: { create: users.map((u) => ({ userId: u.id })) } },
  });
  await prisma.seasonStanding.create({ data: { seasonId: season.id, userId: users[0].id, rank: 1, points: 4321, daysTrained: 7, activities: 7, minutes: 300, weeksGoalMet: 2, currentStreak: 2, bestStreak: 2 } });
  return { users, group };
}

beforeEach(async () => {
  await resetDb();
  __clearRateLimits();
});

describe("vista previa pública", () => {
  it("devuelve exactamente los datos acordados", async () => {
    await seed();
    expect(await getPublicGroupPreview(" abcd-2345 ", NOW)).toEqual({
      name: "Los Bravos",
      description: "El último paga el asado.",
      photoUrl: null,
      memberCount: 4,
      season: { name: "Verano 26/27", startDate: "2026-11-30", daysLeft: 14 },
      faces: [
        { photoUrl: "https://cdn.x/fede.webp", initials: expect.any(String) },
        { photoUrl: null, initials: expect.any(String) },
        { photoUrl: null, initials: expect.any(String) },
      ],
    });
  });

  it("serializada no trae nombres, correos, puntos, ids ni el código", async () => {
    const { users, group } = await seed();
    const json = JSON.stringify(await getPublicGroupPreview("ABCD2345", NOW));
    for (const s of ["Flor", "Rossi", "Nacho", "Fede Sosa", "Maca", "@secret.com", "4321", "ABCD2345", group.id, ...users.map((u) => u.id)]) expect(json).not.toContain(s);
  });

  it("código vencido, ajeno o mal formado: null; sin temporada en curso: season null", async () => {
    const { group } = await seed();
    expect(await getPublicGroupPreview("ZZZZZZZZ", NOW)).toBeNull();
    expect(await getPublicGroupPreview("123", NOW)).toBeNull();
    expect(await getPublicGroupPreview("ABCD2345", new Date("2027-01-03T00:00:00Z"))).toBeNull();
    await prisma.season.deleteMany({ where: { groupId: group.id } });
    expect((await getPublicGroupPreview("ABCD2345", NOW))?.season).toBeNull();
  });

  it("20 consultas por IP cada 15 minutos; otra IP no se entera", async () => {
    for (let i = 0; i < 20; i++) expect((await limitedGroupPreview("ZZZZZZZZ", "1.1.1.1")).status).toBe("invalid");
    expect(await limitedGroupPreview("ZZZZZZZZ", "1.1.1.1")).toEqual({ status: "limited", minutes: 15 });
    expect((await limitedGroupPreview("ZZZZZZZZ", "2.2.2.2")).status).toBe("invalid");
  });
});
