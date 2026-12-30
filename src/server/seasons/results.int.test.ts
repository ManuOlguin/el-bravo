import { beforeEach, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { POINTS, blindSeason } from "@/tests/setup/blind-season";

vi.mock("server-only", () => ({}));
import { getResultsDocument } from "./results";

beforeEach(async () => resetDb());

it("premios con empate y sin ganador, podio, tabla, quienes ya no compiten y cuentas eliminadas", async () => {
  const { users, season } = await blindSeason("hidden", "closed");
  await prisma.seasonAward.deleteMany();
  await prisma.seasonStanding.update({ where: { seasonId_userId: { seasonId: season.id, userId: users.maca.id } }, data: { state: "disqualified" } });
  await prisma.user.update({ where: { id: users.fede.id }, data: { deletedAt: new Date() } });
  await prisma.seasonAward.create({ data: { seasonId: season.id, awardType: "legs", bonusPoints: 0 } });
  await prisma.seasonAward.create({ data: { seasonId: season.id, awardType: "most_days", bonusPoints: 10, winners: { create: [users.nacho, users.flor].map((u) => ({ userId: u.id, value: 17 })) } } });
  const d = await getResultsDocument(season.id);
  expect(d).toMatchObject({ group: "Los Bravos", season: "Verano" });
  expect(d.awards).toEqual([
    { name: "El más constante", detail: "Más días entrenados", winners: ["Flor", "Nacho"], value: "17 días", points: 10 },
    { name: "El Piernas", detail: "Más series de piernas", winners: [], value: "", points: 0 },
  ]);
  expect(d.podium.map((p) => p.name)).toEqual(["Flor", "Nacho", "Cuenta eliminada"]);
  expect(d.table).toHaveLength(3);
  expect(d.out).toEqual([
    { name: "Juli", label: "Se fue", points: POINTS.juli },
    { name: "Maca", label: "Descalificado", points: null },
    { name: "Leo", label: "Descalificado", points: null },
  ]);
});
