import { describe, expect, it } from "vitest";
import type { ScoringEffect } from "@/src/server/scoring/types";
import type { BadgeChange } from "@/src/server/badges/types";
import { moreRecords, recordsTitle, MAX_STEPS, aheadOf, buildCelebrationSteps, climbed, completeNotice, duelRivals, findNewRecords, firstName, orderBefore, passedUsers, placeTitle, rewardsOf, standingsWindow } from "./celebration";
import type { WorkoutPoints } from "./points-breakdown";
import type { Celebration, MaskedPlace, MiniStanding, SeasonStandingWindow } from "./types";

const effect = (o: Partial<ScoringEffect> = {}): ScoringEffect => ({
  seasonId: "s1",
  seasonName: "Temporada",
  groupId: "g1",
  groupName: "Grupo",
  activityPoints: 20,
  activityReason: null,
  totalBefore: 100,
  totalAfter: 120,
  rankBefore: 2,
  rankAfter: 2,
  ...o,
});

const badge = (o: Partial<BadgeChange> = {}): BadgeChange => ({
  code: "b",
  name: "El Persistente",
  iconKey: null,
  levelBefore: 0,
  levelAfter: 1,
  progressBefore: 2,
  progressAfter: 3,
  nextThreshold: 10,
  floor: 0,
  maxLevel: 4,
  ...o,
});

const celebration = (o: Partial<Celebration> = {}): Celebration => ({ today: true, workoutNumber: 7, week: null, records: [], standings: [], points: [], ...o });

const points = (o: Partial<WorkoutPoints> = {}): WorkoutPoints => ({
  seasonId: "s1", seasonName: "Temporada", groupId: "g1", groupName: "Grupo", total: 20,
  rows: [{ label: "El día", points: 10 }, { label: "30 min", points: 10 }],
  week: null, reason: null, sharedDay: false, dayMinutes: 30, minDailyMinutes: 20, ...o,
});
const row = (userId: string, name: string, rank: number, points: number, o: Partial<MiniStanding> = {}): MiniStanding => ({
  userId, who: { id: userId, name, initials: name[0] }, hasProfile: true, state: "active", rank, points, weekDays: 1, weeksMet: [true], totalDays: 1, stats: null, ...o,
});
const me = row("me", "Ana", 1, 120);
const standing = (o: Partial<SeasonStandingWindow> = {}): SeasonStandingWindow => ({ seasonId: "s1", meId: "me", weeklyGoal: 3, rows: [me], rivals: [], passed: [], ahead: null, place: null, ...o });
const week = { done: 3, goal: 3, countsDays: true, counted: true, justMet: true, perfectStreak: 2, days: [{ date: "2026-12-28", count: 1 }], today: "2026-12-28" };
const kinds = (steps: { kind: string }[]) => steps.map((s) => s.kind);

describe("buildCelebrationSteps", () => {
  it("todo a la vez: siete pasos, en orden, con todas las insignias que suben en uno solo", () => {
    const steps = buildCelebrationSteps(
      [effect(), effect({ seasonId: "s2" })],
      [badge({ code: "a" }), badge({ code: "b", levelBefore: 1, levelAfter: 2 }), badge({ code: "p", levelBefore: 1, levelAfter: 1 })],
      celebration({
        week,
        records: [{ exerciseId: "e", exerciseName: "Banca", weightKg: 85, reps: 5, previousKg: 80 }],
        standings: [standing(), standing({ seasonId: "s2" })],
        points: [points(), points({ seasonId: "s2" })],
      })
    );
    expect(kinds(steps)).toEqual(["complete", "points", "season", "week", "records", "badges", "badgeProgress"]);
    expect(steps.length).toBeLessThanOrEqual(MAX_STEPS);
    expect(steps[1]).toMatchObject({ total: 40, seasons: [{ rows: points().rows }, {}] });
    expect(steps[2]).toMatchObject({ seasons: [{ standings: { seasonId: "s1" } }, { standings: { seasonId: "s2" } }] });
    expect(steps[5]).toMatchObject({ changes: [{ code: "a" }, { code: "b" }] });
  });

  it("sin puntos ni logros: una sola pantalla", () => {
    expect(kinds(buildCelebrationSteps([effect({ activityPoints: 0, totalAfter: 100 })], [], null))).toEqual(["complete"]);
  });

  it("dice lo del entrenamiento solo, y la semana y el bono en el paso de la semana", () => {
    const reward = { met: true, points: 20, bonus: 15 };
    const steps = buildCelebrationSteps([effect({ activityPoints: 20, totalBefore: 100, totalAfter: 155 })], [], celebration({ week, points: [points({ week: reward })] }));
    expect(steps[1]).toMatchObject({ kind: "points", total: 20, seasons: [{ rows: points().rows }] });
    expect(steps[2]).toEqual({ kind: "week", week, rewards: [{ seasonId: "s1", seasonName: "Temporada", ...reward }] });
  });

  it("cargado en una semana anterior: el paso de la semana va igual, solo con lo que dio", () => {
    const e = effect({ activityPoints: 20, totalBefore: 100, totalAfter: 140 });
    const steps = buildCelebrationSteps([e], [], celebration({ points: [points({ week: { met: true, points: 20, bonus: 0 } })] }));
    expect(steps.at(-1)).toMatchObject({ kind: "week", week: null, rewards: [{ points: 20 }] });
  });

  it("si la semana ya estaba cumplida, no la festeja de nuevo", () => {
    expect(rewardsOf([effect({ totalAfter: 104 })], celebration({ points: [points({ week: { met: true, points: 20, bonus: 0 } })] }))).toEqual([]);
  });

  it("un desglose que no cierra no se muestra; con 0 propios no hay paso de puntos", () => {
    const steps = buildCelebrationSteps([effect({ activityPoints: 26 })], [], celebration({ points: [points({ total: 46 })] }));
    expect(steps[1]).toMatchObject({ kind: "points", total: 26, seasons: [{ rows: [] }] });
    expect(kinds(buildCelebrationSteps([effect({ activityPoints: 0 })], [], celebration({ standings: [standing()] })))).toEqual(["complete", "season"]);
  });

  it("con los puestos tapados (sin filas) no hay paso de temporada", () => {
    expect(kinds(buildCelebrationSteps([effect()], [], celebration({ standings: [standing({ rows: [] })] })))).toEqual(["complete", "points"]);
  });

  it("ya estaba guardado: una sola pantalla que lo dice", () => {
    expect(buildCelebrationSteps([effect()], [badge()], null, true)).toEqual([
      { kind: "complete", workoutNumber: null, notice: { title: "Ya estaba guardado", text: "No se duplicó." } },
    ]);
  });

  it("como mucho 3 récords", () => {
    const records = Array.from({ length: 5 }, (_, i) => ({ exerciseId: `e${i}`, exerciseName: `E${i}`, weightKg: 50 + i, reps: 5, previousKg: 40 }));
    expect(buildCelebrationSteps([], [], celebration({ records })).find((s) => s.kind === "records")).toMatchObject({ records: { length: 3 }, total: 5 });
  });

  it("el título cuenta todos los récords, no los que entran en la lista", () => {
    expect(recordsTitle(1)).toBe("¡Récord nuevo!");
    expect(recordsTitle(5)).toBe("¡5 récords nuevos!");
    expect(moreRecords(5, 3)).toBe("y 2 más");
    expect(moreRecords(3, 3)).toBeNull();
  });

  it("avance de insignias: las 3 más cerca del próximo nivel, sin las de nivel máximo", () => {
    const same = (code: string, progressAfter: number, nextThreshold: number | null) =>
      badge({ code, levelBefore: 1, levelAfter: 1, progressBefore: progressAfter - 1, progressAfter, nextThreshold });
    const step = buildCelebrationSteps([], [same("a", 2, 10), same("b", 4, 5), same("c", 6, 10), same("d", 9, 30), same("max", 99, null)], null).at(-1);
    expect(step).toMatchObject({ kind: "badgeProgress", changes: [{ code: "b" }, { code: "c" }, { code: "d" }] });
  });

  it("climbed: solo si mejoró (no si bajó, se mantuvo o es su primer puesto)", () => {
    const cases = [[3, 1], [2, 3], [2, 2], [null, 1]] as const;
    expect(cases.map(([rankBefore, rankAfter]) => climbed(effect({ rankBefore, rankAfter })))).toEqual([true, false, false, false]);
  });
});

describe("completeNotice", () => {
  it("un reintento dice si lo guardado cambió", () => {
    expect(completeNotice([], null, true)).toEqual({ title: "Ya estaba guardado", text: "No se duplicó." });
    expect(completeNotice([], null, true, true)).toEqual({ title: "Ya estaba guardado", text: "Quedó con lo último que cargaste." });
  });
  const none = effect({ activityPoints: 0, totalAfter: 100 });
  const title = (p: Partial<WorkoutPoints>, e = none, today = true) => completeNotice([e], celebration({ today, points: [points(p)] }), false);
  it("dice por qué no sumó o que se juntó con otro del día", () => {
    expect(completeNotice([], celebration(), false)?.title).toBe("No suma en ninguna temporada");
    expect(title({ dayMinutes: null })?.title).toBe("Esta actividad no cuenta en Temporada");
    expect(title({ dayMinutes: 15 })).toEqual({ title: "El día todavía no llega a 20 minutos", text: "Van 15 min. Con 5 más, suma." });
    expect(title({ dayMinutes: 240 })?.title).toBe("Hoy ya habías llegado al tope del día");
    expect(title({ dayMinutes: 240 }, none, false)?.title).toBe("Ese día ya habías llegado al tope del día");
    expect(title({ dayMinutes: 70, sharedDay: true }, effect({ activityPoints: 6, totalAfter: 106 }))).toEqual({
      title: "Sumó 6 a lo de hoy", text: "Los minutos del día se juntan: 1 h 10 min en total.",
    });
    // Empezó antes que otro del día: el reparto cambia, y su número no es lo que subió el total.
    expect(title({ dayMinutes: 70, sharedDay: true }, effect({ activityPoints: 26, totalAfter: 104 }))?.title).toBe("Se juntó con lo de hoy");
    expect(title({ dayMinutes: 240 }, effect({ activityPoints: 26, totalAfter: 100 }))?.text).toBe("Tu total no cambia. Queda en tu historial.");
    expect(title({}, effect())).toBeNull();
  });
});

describe("aheadOf", () => {
  it("diferencia de ahora y de antes con quien quedó arriba; el primero no tiene", () => {
    const rows = [row("n", "Nacho Paz", 1, 150), { ...me, rank: 2 }];
    expect(aheadOf(rows, "me", 100)).toEqual({ name: "Nacho", gap: 30, gapBefore: 50 });
    expect(aheadOf([me], "me", 100)).toBeNull();
  });
  it("una cuenta eliminada se nombra entera", () => {
    const gone = row("x", "Cuenta eliminada", 1, 150, { hasProfile: false });
    expect(aheadOf([gone, { ...me, rank: 2 }], "me", 100)?.name).toBe("Cuenta eliminada");
  });
});

describe("findNewRecords", () => {
  const sets = [
    { exerciseId: "bench", exerciseName: "Press de banca", weightKg: 80, reps: 8 },
    { exerciseId: "bench", exerciseName: "Press de banca", weightKg: 85, reps: 5 },
    { exerciseId: "squat", exerciseName: "Sentadillas", weightKg: 100, reps: 5 },
    { exerciseId: "row", exerciseName: "Remo", weightKg: 60, reps: 10 },
  ];

  it("toma el mejor peso del entrenamiento y lo compara con el mejor anterior", () => {
    const r = findNewRecords(sets, new Map([["bench", 82.5], ["squat", 100]]));
    expect(r).toEqual([{ exerciseId: "bench", exerciseName: "Press de banca", weightKg: 85, reps: 5, previousKg: 82.5 }]);
  });

  it("igualar el récord no es récord; sin historial del ejercicio tampoco", () => {
    expect(findNewRecords(sets, new Map([["squat", 100]]))).toEqual([]);
  });

  it("ordena por mayor mejora en kg", () => {
    const r = findNewRecords(sets, new Map([["bench", 84], ["row", 50]]));
    expect(r.map((x) => x.exerciseId)).toEqual(["row", "bench"]);
  });
});

describe("passedUsers", () => {
  const standings = [
    row("me", "Ana Demo", 1, 300),
    row("b", "Beto Pérez", 2, 250),
    row("c", "Caro", 3, 200),
    row("d", "Cuenta eliminada", 4, 100, { hasProfile: false }),
  ];

  it("de 3° a 1°: pasó a los que ahora están 2° y 3°", () => {
    expect(passedUsers(standings, "me", 3, 1)).toEqual(["Beto", "Caro"]);
  });

  it("una cuenta eliminada se nombra entera", () => {
    // De 4° a 3°: pasó al que ahora está 4°.
    expect(passedUsers([row("me", "Ana", 3, 200), standings[3]], "me", 4, 3)).toEqual(["Cuenta eliminada"]);
  });

  it("firstName", () => {
    expect([firstName("  Beto  Pérez "), firstName(null), firstName("")]).toEqual(["Beto", "alguien", "alguien"]);
  });
});

describe("mini tabla del ranking", () => {
  const at = (userId: string, rank: number, points: number) => row(userId, userId, rank, points);
  const table = [at("a", 1, 300), at("b", 2, 250), at("me", 3, 240), at("c", 4, 200), at("d", 5, 100)];

  it("ventana: uno arriba y uno abajo; en los bordes se corre para mostrar 3", () => {
    expect(standingsWindow(table, "me").map((r) => r.userId)).toEqual(["b", "me", "c"]);
    expect(standingsWindow(table, "a").map((r) => r.userId)).toEqual(["a", "b", "me"]);
    expect(standingsWindow(table, "d").map((r) => r.userId)).toEqual(["me", "c", "d"]);
    expect(standingsWindow(table.slice(0, 2), "a").map((r) => r.userId)).toEqual(["a", "b"]);
    expect(standingsWindow(table, "nadie")).toEqual([]);
  });

  it("orden de antes: con los puntos previos del usuario, que pierde los empates", () => {
    // Ahora: a 300, me 260, b 250. Antes tenía 240: estaba abajo de b.
    const after = [at("a", 1, 300), at("me", 2, 260), at("b", 3, 250)];
    expect(orderBefore(after, "me", 240)).toEqual(["a", "b", "me"]);
    // Empate antes (250 = 250): queda abajo, todavía no lo había pasado.
    expect(orderBefore(after, "me", 250)).toEqual(["a", "b", "me"]);
    // No subió: mismo orden.
    expect(orderBefore(after, "me", 255)).toEqual(["a", "me", "b"]);
  });
});

describe("rivales del cara a cara", () => {
  const ids = (rows: MiniStanding[], me = "me") => duelRivals(rows, me).map((r) => r.who.id).sort();
  const p = (id: string, points: number) => row(id, id, 1, points);
  it("en el medio: el de adelante y el de atrás", () => {
    expect(ids([p("a", 90), p("b", 80), p("me", 70), p("c", 60), p("d", 50)])).toEqual(["b", "c"]);
  });
  it("los empatados van además del de adelante y el de atrás, hasta tres", () => {
    expect(ids([p("a", 90), p("t1", 70), p("me", 70), p("t2", 70), p("c", 60)])).toEqual(["a", "c", "t1", "t2"]);
    expect(ids([p("a", 90), p("t1", 70), p("t2", 70), p("t3", 70), p("t4", 70), p("me", 70), p("c", 60)])).toEqual(["a", "c", "t1", "t2", "t3"]);
  });
  it("sin nadie atrás, el segundo de adelante; primero, el segundo de atrás", () => {
    expect(ids([p("a", 90), p("b", 80), p("c", 75), p("me", 70)])).toEqual(["b", "c"]);
    expect(ids([p("me", 90), p("b", 80), p("c", 75), p("d", 70)])).toEqual(["b", "c"]);
  });
  it("sola, o fuera de la tabla: nadie", () => {
    expect(ids([p("me", 90)])).toEqual([]);
    expect(ids([p("a", 90)])).toEqual([]);
  });
});

describe("festejo con puntos tapados", () => {
  const place = (o: Partial<MaskedPlace> = {}): MaskedPlace => ({ mode: "chase", me: row("me", "Fede", 3, 441), above: null, passed: null, totalWeeks: 6, ...o });

  it("el título dice el puesto solo si se puede", () => {
    expect(placeTitle(place())).toBe("Vas 3.º");
    expect(placeTitle(place({ me: row("me", "Fede", 2, 441), passed: "Nacho" }))).toBe("¡Subiste al 2.º!");
    expect(placeTitle(place({ mode: "hidden", me: { ...row("me", "Fede", 3, 441), rank: null } }))).toBe("Tus puntos");
  });
  it("sin filas pero con lugar tapado, el paso de la temporada va igual", () => {
    const steps = buildCelebrationSteps([effect()], [], celebration({ standings: [standing({ rows: [], place: place() })] }));
    expect(kinds(steps)).toEqual(["complete", "points", "season"]);
    expect(steps[2]).toMatchObject({ seasons: [{ standings: { place: { mode: "chase" } } }] });
  });
});
