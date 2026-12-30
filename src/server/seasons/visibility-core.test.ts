import { describe, expect, it } from "vitest";
import type { ScoringEffect, StandingRow } from "@/src/server/scoring/types";
import { buildStandingsView, othersPointsVisible, seasonPhase, viewEffect, type PointsVisibility } from "./visibility-core";

const row = (userId: string, name: string, rank: number, points: number, o: Partial<StandingRow> = {}): StandingRow => ({
  userId, name, photoUrl: null, state: "active", rank, points, daysTrained: points / 10, activities: 4, weeksGoalMet: 1, currentStreak: 1, bestStreak: 1, minutes: 90, ...o,
});
const ACTIVE = [row("flor", "Flor", 1, 502), row("nacho", "Nacho", 2, 490), row("fede", "Fede", 3, 380), row("maca", "Maca", 4, 340)];
const OUT = [row("maxi", "Maxi", 5, 0, { state: "disqualified" }), row("juli", "Juli", 5, 260, { state: "left" })];
const weeks = new Map(ACTIVE.map((r) => [r.userId, { weekDays: 2, weeksMet: [true, false] }]));
const base = { totalWeeks: 4, inactive: OUT, weeks };
const view = (mode: PointsVisibility, viewerId = "fede", active = ACTIVE) => buildStandingsView({ ...base, mode, phase: "open", viewerId, active });

describe("buildStandingsView", () => {
  it("all: todo a la vista, por puesto; quien ya no compite, al final y sin puesto", () => {
    const v = view("all");
    expect(v).toMatchObject({ mode: "all", revealed: false, sealed: false, totalWeeks: 4, above: null });
    expect(v.rows.map((r) => [r.userId, r.rank, r.points])).toEqual([["flor", 1, 502], ["nacho", 2, 490], ["fede", 3, 380], ["maca", 4, 340]]);
    expect(v.inactive.map((r) => [r.userId, r.rank, r.points])).toEqual([["juli", null, 260], ["maxi", null, null]]);
  });
  it("chase: vos y quien tenés arriba; el resto tapado y por nombre", () => {
    const v = view("chase");
    expect(v.rows.map((r) => [r.userId, r.rank, r.points, r.totalDays])).toEqual([
      ["fede", 3, 380, 38], ["flor", null, null, null], ["maca", null, null, null], ["nacho", 2, 490, null],
    ]);
    expect(v.above).toMatchObject({ gap: 110, row: { userId: "nacho", points: 490, stats: null } });
    expect(v.me).toMatchObject({ rank: 3, points: 380, stats: { minutes: 90 } });
    expect(v.inactive.map((r) => r.points)).toEqual([null, null]);
  });
  it("chase: primero no tiene a nadie arriba; un empate cuenta como arriba con 0", () => {
    expect(view("chase", "flor").above).toBeNull();
    const tied = [row("flor", "Flor", 1, 400), row("fede", "Fede", 1, 400)];
    expect(view("chase", "fede", tied).above).toMatchObject({ gap: 0, row: { userId: "flor" } });
  });
  it("hidden: solo tus puntos, sin tu puesto; la semana de todos se ve", () => {
    const v = view("hidden");
    expect(v.me).toMatchObject({ rank: null, points: 380, totalDays: 38 });
    expect(v.above).toBeNull();
    for (const r of v.rows.filter((x) => x.userId !== "fede")) expect(r).toMatchObject({ rank: null, points: null, totalDays: null, stats: null });
    expect(v.rows.every((r) => r.weekDays === 2 && r.weeksMet.length === 2)).toBe(true);
  });
  it("una cuenta eliminada no lleva nombre ni link", () => {
    const v = view("hidden", "fede", [...ACTIVE.slice(1), row("flor", "Flor", 1, 502, { deletedAt: new Date() })]);
    expect(v.rows.find((r) => r.userId === "flor")).toMatchObject({ who: { name: "Cuenta eliminada" }, hasProfile: false });
  });
  it("quien se fue ve sus propios puntos; el descalificado, no", () => {
    expect(view("hidden", "juli").me).toMatchObject({ state: "left", rank: null, points: 260 });
    expect(view("hidden", "maxi").me).toMatchObject({ state: "disqualified", points: null });
  });
  it("quien no participa ve la tabla tapada y nada propio", () => {
    expect(view("chase", "nadie")).toMatchObject({ me: null, above: null });
  });
  it("terminada: sellada no manda nada; publicada manda todo, sea cual sea el modo", () => {
    const ended = { ...base, mode: "hidden" as const, viewerId: "fede", active: ACTIVE };
    expect(buildStandingsView({ ...ended, phase: "sealed" })).toEqual({
      mode: "hidden", revealed: false, sealed: true, totalWeeks: 4, me: null, above: null, rows: [], inactive: [],
    });
    const v = buildStandingsView({ ...ended, phase: "revealed" });
    expect(v).toMatchObject({ revealed: true, sealed: false });
    expect(v.rows.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
  });
});

describe("seasonPhase", () => {
  const s = { ended: true, closed: true, published: false, opened: false, viewerIsAdmin: true };
  it("ni un admin ve nada hasta que alguno abre", () => expect(seasonPhase(s)).toBe("sealed"));
  it("abierta: la ven los admins, el grupo no", () => {
    expect(seasonPhase({ ...s, opened: true })).toBe("revealed");
    expect(seasonPhase({ ...s, opened: true, viewerIsAdmin: false })).toBe("sealed");
  });
  it("reabierta, aunque haya quedado marcada como publicada o abierta: no se ve nada de más", () => {
    const marked = { ...s, closed: false, published: true, opened: true };
    expect(seasonPhase({ ...marked, ended: false })).toBe("open");
    expect(seasonPhase(marked)).toBe("sealed"); // su fecha de fin ya pasó
  });
  it("en curso y publicada", () => {
    expect(seasonPhase({ ...s, ended: false, closed: false })).toBe("open");
    expect(seasonPhase({ ...s, published: true, viewerIsAdmin: false })).toBe("revealed");
  });
});

describe("viewEffect y puntos ajenos", () => {
  const e: ScoringEffect = { seasonId: "s", seasonName: "T", groupId: "g", groupName: "G", activityPoints: 20, activityReason: null, totalBefore: 100, totalAfter: 120, rankBefore: 3, rankAfter: 2 };
  it("hidden no dice el puesto", () => {
    expect(viewEffect(e, "hidden", "open")).toEqual({ ...e, rankBefore: null, rankAfter: 0 });
  });
  it("terminada sin publicar, ni tu total: solo lo que sumó o restó este entrenamiento", () => {
    expect(viewEffect(e, "all", "sealed")).toEqual({ ...e, rankBefore: null, rankAfter: 0, totalBefore: 0, totalAfter: 20 });
    expect(viewEffect({ ...e, totalBefore: 120, totalAfter: 100 }, "all", "sealed")).toMatchObject({ totalBefore: 20, totalAfter: 0 });
  });
  it("all y chase quedan igual", () => {
    expect(viewEffect(e, "all", "open")).toEqual(e);
    expect(viewEffect(e, "chase", "open")).toEqual(e);
  });
  it("puntos ajenos: en juego solo en all; después, solo con los resultados publicados", () => {
    expect([othersPointsVisible("all", "open"), othersPointsVisible("chase", "open"), othersPointsVisible("hidden", "open")]).toEqual([true, false, false]);
    expect([othersPointsVisible("all", "sealed"), othersPointsVisible("hidden", "revealed")]).toEqual([false, true]);
  });
});
