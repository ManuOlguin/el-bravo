import { beforeEach, describe, expect, it, vi } from "vitest";
import { prisma, resetDb } from "@/tests/setup/db";
import { blindSeason } from "@/tests/setup/blind-season";

vi.mock("server-only", () => ({}));

import { emitPendingResults } from "@/src/server/notifications/emit";
import { publishUntouchedSeasons } from "./lifecycle";

const at = (iso: string) => new Date(iso);
const pending = () => prisma.notification.findMany({ where: { type: "season_results_pending" }, select: { recipientId: true, createdAt: true, data: true } });
/** `createdAt` lo pone la base con la hora real: para el test se lo fija al momento simulado. */
async function warn(now: Date) {
  await emitPendingResults(now);
  await prisma.notification.updateMany({ where: { type: "season_results_pending" }, data: { createdAt: now } });
}

beforeEach(async () => resetDb());

describe("resultados que nadie tocó (se cerró el 30/11 a las 00:15)", () => {
  it("avisa solo a los admins el día 5 y publica el 7", async () => {
    const { users, season } = await blindSeason("all", "closed");
    await warn(at("2026-12-04T12:30:00Z"));
    expect(await pending()).toHaveLength(0);
    await warn(at("2026-12-05T12:30:00Z"));
    await emitPendingResults(at("2026-12-06T12:30:00Z")); // no repite
    const rows = await pending();
    expect(rows.map((r) => r.recipientId)).toEqual([users.flor.id]);
    expect(rows[0].data).toMatchObject({ kind: "auto_publish", publishesOn: "2026-12-07" });
    expect(await publishUntouchedSeasons(at("2026-12-06T03:15:00Z"))).toEqual([]);
    expect(await publishUntouchedSeasons(at("2026-12-07T03:15:00Z"))).toEqual([season.id]);
    expect(await publishUntouchedSeasons(at("2026-12-08T03:15:00Z"))).toEqual([]);
  });

  it("abierta por un admin: nunca sola; un recordatorio por semana", async () => {
    const { season } = await blindSeason("all", "opened");
    await prisma.season.update({ where: { id: season.id }, data: { resultsOpenedAt: at("2026-12-01T15:00:00Z") } });
    for (const day of ["05", "08", "09", "10", "15", "16"]) await emitPendingResults(at(`2026-12-${day}T15:30:00Z`));
    expect((await pending()).map((r) => (r.data as { kind: string }).kind)).toEqual(["reminder", "reminder"]);
    expect(await publishUntouchedSeasons(at("2027-03-01T03:15:00Z"))).toEqual([]);
  });

  it("una temporada rota no frena a las demás", async () => {
    const { users, season } = await blindSeason("all", "closed");
    // Primera en la lista (`id` "0…") y con una zona que no existe: armar la fecha falla.
    await prisma.group.create({
      data: {
        name: "Rota", timezone: "Marte/Base", members: { create: [{ userId: users.nacho.id, role: "admin" }] },
        seasons: { create: { id: "0rota", name: "R", startDate: season.startDate, endDate: season.endDate, resultsReveal: "manual", finalizedAt: season.finalizedAt } },
      },
    });
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await emitPendingResults(at("2026-12-05T12:30:00Z"))).toEqual([season.id]);
    expect(quiet).toHaveBeenCalledTimes(1);
    quiet.mockRestore();
    expect((await pending()).map((r) => r.recipientId)).toEqual([users.flor.id]);
  });

  it("sin ningún admin que la reciba espera los 7 días igual", async () => {
    const { group, season } = await blindSeason("all", "closed");
    await prisma.groupMember.updateMany({ where: { groupId: group.id }, data: { role: "member" } });
    expect(await publishUntouchedSeasons(at("2026-12-06T23:00:00Z"))).toEqual([]);
    expect(await publishUntouchedSeasons(at("2026-12-07T03:15:00Z"))).toEqual([season.id]);
  });

  it("si el admin apagó la notificación, igual se publica a los 7 días", async () => {
    const { users, season } = await blindSeason("all", "closed");
    await prisma.notificationPreference.create({ data: { userId: users.flor.id, type: "season_results_pending", inApp: false } });
    expect(await publishUntouchedSeasons(at("2026-12-07T03:15:00Z"))).toEqual([season.id]);
  });
});
