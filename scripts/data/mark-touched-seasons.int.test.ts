import { beforeEach, describe, expect, it, vi } from "vitest";
import { localDateToDbDate } from "@/src/lib/time";
import { prisma, resetDb } from "@/tests/setup/db";
import { applyTouched, planTouched, printTouched, revertTouched, type TouchedSeason } from "./mark-touched-seasons";

vi.mock("server-only", () => ({}));
import { publishUntouchedSeasons } from "@/src/server/seasons/lifecycle";

const CLOSED = new Date("2026-11-30T15:00:00Z");
const LATER = new Date("2026-12-20T03:15:00Z");
/** Justo antes del deploy. */
const BEFORE = new Date("2026-12-01T03:00:00Z");
const NONE = { finalizedAt: null, resultsPublishedAt: null, resultsOpenedAt: null };

async function seed() {
  const group = await prisma.group.create({ data: { name: "Los Bravos" } });
  const mk = (name: string, data: Partial<Record<keyof typeof NONE, Date | null>> & { resultsReveal: "auto" | "manual" }) =>
    prisma.season.create({ data: { groupId: group.id, name, startDate: localDateToDbDate("2026-11-02"), endDate: localDateToDbDate("2026-11-29"), ...NONE, ...data } });
  return {
    closed: await mk("Cerrada a mano", { resultsReveal: "manual", finalizedAt: CLOSED }),
    open: await mk("Sin cerrar", { resultsReveal: "manual" }),
    published: await mk("Publicada", { resultsReveal: "manual", finalizedAt: CLOSED, resultsPublishedAt: CLOSED }),
    auto: await mk("Automática", { resultsReveal: "auto", finalizedAt: CLOSED }),
    after: await mk("Cerrada por el cron", { resultsReveal: "manual", finalizedAt: LATER }),
    opened: await mk("Ya abierta", { resultsReveal: "manual", finalizedAt: CLOSED, resultsOpenedAt: LATER }),
  };
}
const openedAt = async () => Object.fromEntries((await prisma.season.findMany()).map((s) => [s.name, s.resultsOpenedAt]));
const run = async () => {
  let saved: TouchedSeason[] = [];
  await applyTouched(await planTouched({ before: BEFORE }), (x) => (saved = x));
  return saved;
};

describe("mark-touched-seasons", () => {
  beforeEach(resetDb);

  it("marca solo las cerradas a mano y sin publicar; repetirlo no cambia nada; se deshace", async () => {
    const s = await seed();
    const before = await openedAt();
    const lines: string[] = [];
    printTouched(await planTouched({ before: BEFORE }), (l) => lines.push(l));
    expect(lines).toEqual([
      "Cerradas antes del 2026-12-01T03:00:00.000Z.",
      "Marca 1:",
      `  Los Bravos · Cerrada a mano (${s.closed.id}), cerrada el 2026-11-30T15:00:00.000Z`,
      "Deja como están 3, cerradas y sin publicar:",
      `  Los Bravos · Automática (${s.auto.id}), cerrada el 2026-11-30T15:00:00.000Z: se publica sola`,
      `  Los Bravos · Ya abierta (${s.opened.id}), cerrada el 2026-11-30T15:00:00.000Z: un admin ya la abrió o ya está marcada`,
      `  Los Bravos · Cerrada por el cron (${s.after.id}), cerrada el 2026-12-20T03:15:00.000Z: se cerró después de esa fecha`,
    ]);
    expect(await openedAt()).toEqual(before); // simular no escribe

    const saved = await run();
    expect(await openedAt()).toEqual({ ...before, "Cerrada a mano": CLOSED });
    expect((await planTouched({ before: BEFORE })).touch).toEqual([]);

    await revertTouched(saved, () => {});
    expect(await openedAt()).toEqual(before);
  });

  it("una marcada no se publica sola nunca; sin marcar, sí", async () => {
    const s = await seed();
    await run();
    expect(await publishUntouchedSeasons(LATER)).not.toContain(s.closed.id);
    await prisma.season.update({ where: { id: s.closed.id }, data: { resultsOpenedAt: null } });
    expect(await publishUntouchedSeasons(LATER)).toContain(s.closed.id);
  });

  it("la fecha es un corte: la que se cerró en ese instante o después queda como está", async () => {
    await seed();
    expect((await planTouched({ before: CLOSED })).touch).toEqual([]);
    expect((await planTouched({ before: new Date(CLOSED.getTime() + 1) })).touch.map((t) => t.label)).toEqual(["Los Bravos · Cerrada a mano"]);
  });

  it("no pisa lo que cambió en el medio, ni al deshacer", async () => {
    const s = await seed();
    const plan = await planTouched({ before: BEFORE });
    await prisma.season.update({ where: { id: s.closed.id }, data: { finalizedAt: null } }); // la reabrieron
    await applyTouched(plan, () => {});
    expect((await openedAt())["Cerrada a mano"]).toBeNull();

    await prisma.season.update({ where: { id: s.closed.id }, data: { finalizedAt: CLOSED } });
    const saved = await run();
    await prisma.season.update({ where: { id: s.closed.id }, data: { resultsPublishedAt: LATER } });
    const lines: string[] = [];
    await revertTouched(saved, (l) => lines.push(l));
    expect(lines).toEqual(["  Los Bravos · Cerrada a mano: cambió después, no se toca"]);
    expect((await openedAt())["Cerrada a mano"]).toEqual(CLOSED);
  });
});
