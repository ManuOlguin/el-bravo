import { describe, expect, it } from "vitest";
import type { StandingsView, ViewRow } from "@/src/server/seasons/visibility";
import { averagePhrase, averagePoints, buildBoard, countdown, distancePhrase, metricUnit, metricValue, moduleRows, rowsBy, seasonWeek, weekCells, type Board } from "./board";
import { weekTarget } from "@/src/server/scoring/compute";

const WEEKS = ["2026-11-02", "2026-11-09", "2026-11-16"];
const TODAY = "2026-11-11";

type P = { id: string; rank: number; points: number; days?: number; streak?: number; minutes?: number };
const viewRow = (p: P, viewerId: string): ViewRow => ({
  userId: p.id, who: { id: p.id, name: `${p.id} Apellido`, initials: `${p.id[0]}A`, photoUrl: null, ...(p.id === viewerId ? { you: true } : {}) }, hasProfile: true,
  state: "active", rank: p.rank, points: p.points, weekDays: 1, weeksMet: [true, false], totalDays: p.days ?? 0,
  stats: { weeksGoalMet: 1, bestStreak: p.streak ?? 1, currentStreak: 1, minutes: p.minutes ?? 0, activities: p.days ?? 0 },
});
/** Lo que manda `standingsView` cuando el modo tapa a los demás. */
const masked = (r: ViewRow): ViewRow => (r.who.you ? r : { ...r, rank: null, points: null, totalDays: null, stats: null });

function view(people: P[], viewerId: string, over: Partial<StandingsView> = {}): StandingsView {
  const all = people.map((p) => viewRow(p, viewerId));
  const rows = over.mode && over.mode !== "all" && !over.revealed ? all.map(masked) : all;
  return { mode: "all", revealed: false, sealed: false, totalWeeks: WEEKS.length, me: rows.find((r) => r.who.you) ?? null, above: null, rows, inactive: [], ...over };
}
const DAYS = new Map([["Fede", new Map([["2026-11-02", 3], ["2026-11-09", 1]])]]);
const board = (people: P[], viewerId: string, over: Partial<StandingsView> = {}): Board => buildBoard({ view: view(people, viewerId, over), weekKeys: WEEKS, closed: false, days: DAYS })!;
const FIVE: P[] = [
  { id: "Flor", rank: 1, points: 502 }, { id: "Nacho", rank: 2, points: 490 }, { id: "Fede", rank: 3, points: 380 },
  { id: "Maca", rank: 4, points: 352 }, { id: "Lu", rank: 5, points: 339 },
];
const text = (b: Board) => distancePhrase(b.rows).map((p) => p.text).join("");

describe("weekCells", () => {
  it("cumplida, en curso y por venir", () => {
    expect(weekCells(WEEKS, [true, false], false, null).map((w) => w.state)).toEqual(["met", "current", "future"]);
  });
  it("la que terminó sin cumplirse; si la temporada terminó, tampoco hay una en curso", () => {
    expect(weekCells(WEEKS, [false, false], false, null).map((w) => w.state)).toEqual(["missed", "current", "future"]);
    expect(weekCells(WEEKS, [false, true, false], true, null).map((w) => w.state)).toEqual(["missed", "met", "missed"]);
  });
  it("sin empezar, todas por venir", () => {
    expect(weekCells(WEEKS, [], false, null).map((w) => w.state)).toEqual(["future", "future", "future"]);
  });
});

describe("weekTarget", () => {
  it("una semana cortada pide solo los días que entran", () => {
    const season = { weeklyGoal: 3, startDate: "2026-11-07", endDate: "2026-11-16" };
    expect(WEEKS.map((k) => weekTarget(season, k))).toEqual([2, 3, 1]);
  });
});

describe("buildBoard", () => {
  it("suma semanas y nombre corto a cada fila, sin tocar el resto", () => {
    const b = board(FIVE, "Fede");
    expect(b.me).toMatchObject({ shortName: "Fede", rank: 3, points: 380, who: { id: "Fede", you: true } });
    expect(b.me!.weeks.map((w) => [w.state, w.days])).toEqual([["met", 3], ["current", 1], ["future", 0]]);
    expect(b.rows[0].weeks.map((w) => w.days)).toEqual([0, 0, 0]);
  });
  it("con un modo que tapa, de los demás se ven las semanas pero no los días", () => {
    const b = board(FIVE, "Fede", { mode: "hidden" });
    expect(b.rows[0].weeks.map((w) => [w.state, w.days])).toEqual([["met", null], ["current", null], ["future", null]]);
    expect(b.me!.weeks.map((w) => w.days)).toEqual([3, 1, 0]);
  });
  it("una cuenta eliminada va con el nombre entero", () => {
    const v = view(FIVE, "Fede");
    v.rows[0] = { ...v.rows[0], hasProfile: false, who: { id: "Flor", name: "Cuenta eliminada", initials: "", photoUrl: null } };
    expect(buildBoard({ view: v, weekKeys: WEEKS, closed: false, days: DAYS })!.rows[0].shortName).toBe("Cuenta eliminada");
  });
  it("sellada no hay tabla", () => {
    expect(buildBoard({ view: view([], "Fede", { sealed: true }), weekKeys: WEEKS, closed: true, days: new Map() })).toBeNull();
  });
});

describe("moduleRows", () => {
  it("podio y las dos siguientes; tu fila aparte solo si quedaste afuera", () => {
    const six = [...FIVE, { id: "Juli", rank: 6, points: 261 }];
    const inside = moduleRows(board(six, "Fede"));
    expect(inside.podium.map((r) => r.who.id)).toEqual(["Flor", "Nacho", "Fede"]);
    expect(inside.rest.map((r) => r.who.id)).toEqual(["Maca", "Lu"]);
    expect(inside.mine).toBeNull();
    expect(moduleRows(board(six, "Juli")).mine?.who.id).toBe("Juli");
  });
  it("sin puestos no hay podio", () => {
    const b = board(FIVE, "Fede");
    b.rows[0].rank = null;
    expect(moduleRows(b)).toMatchObject({ podium: [] });
    expect(moduleRows(b).rest).toHaveLength(5);
  });
});

describe("distancePhrase", () => {
  it("en el medio, primero y último", () => {
    expect(text(board(FIVE, "Fede"))).toBe("Estás a 110 de Nacho. Maca, a 28 tuyos.");
    expect(text(board(FIVE, "Flor"))).toBe("Vas primero. Nacho, a 12 tuyos.");
    expect(text(board(FIVE, "Lu"))).toBe("Estás a 13 de Maca.");
  });
  it("puesto compartido y desempate con los mismos puntos", () => {
    expect(text(board([{ id: "Flor", rank: 1, points: 50 }, { id: "Fede", rank: 1, points: 50 }], "Fede"))).toBe("Compartís el puesto con Flor.");
    expect(text(board([{ id: "Flor", rank: 1, points: 50 }, { id: "Fede", rank: 2, points: 50 }], "Fede"))).toBe("Tenés los mismos puntos que Flor, que va arriba por el desempate.");
    expect(text(board([{ id: "Fede", rank: 1, points: 50 }, { id: "Flor", rank: 2, points: 50 }], "Fede"))).toBe("Vas primero. Flor tiene los mismos puntos.");
  });
  it("vacía si estás solo, si no competís o si hay puntos tapados", () => {
    expect(text(board([FIVE[0]], "Flor"))).toBe("");
    expect(text(board(FIVE, "Otra"))).toBe("");
    const b = board(FIVE, "Fede");
    b.rows[0].points = null;
    expect(text(b)).toBe("");
  });
});

describe("rowsBy", () => {
  const people: P[] = [
    { id: "Flor", rank: 1, points: 50, days: 4 }, { id: "Nacho", rank: 2, points: 40, days: 6 },
    { id: "Fede", rank: 3, points: 30, days: 4 }, { id: "Maca", rank: 4, points: 20, days: 1 },
  ];
  it("por puntos, del cuarto en adelante", () => {
    expect(rowsBy(board(people, "Fede").rows, "points").map((r) => [r.row.who.id, r.rank, r.value])).toEqual([["Maca", 4, 20]]);
  });
  it("por puntos con empate vale el puesto del servidor, no la posición", () => {
    const tied: P[] = [...people.slice(0, 3), { id: "Lu", rank: 4, points: 20 }, { id: "Maca", rank: 4, points: 20 }, { id: "Juli", rank: 6, points: 5 }];
    expect(rowsBy(board(tied, "Fede").rows, "points").map((r) => r.rank)).toEqual([4, 4, 6]);
  });
  it("cada dato sale de lo suyo: la racha es la mejor y las semanas no son los días", () => {
    const row = board(people, "Fede").rows[0];
    row.stats = { weeksGoalMet: 2, bestStreak: 5, currentStreak: 1, minutes: 90, activities: 8 };
    expect((["points", "days", "weeks", "streak", "minutes"] as const).map((m) => metricValue(row, m))).toEqual([50, 4, 2, 5, 90]);
  });
  it("por días van todos y el empate comparte puesto", () => {
    expect(rowsBy(board(people, "Fede").rows, "days").map((r) => [r.row.who.id, r.rank, r.value])).toEqual([
      ["Nacho", 1, 6], ["Flor", 2, 4], ["Fede", 2, 4], ["Maca", 4, 1],
    ]);
    expect(rowsBy(board(people, "Fede", { mode: "hidden" }).rows, "days")[1]).toMatchObject({ rank: null, value: null });
  });
  it("unidades en singular y plural", () => {
    expect([metricUnit("days", 1), metricUnit("days", 2), metricUnit("weeks", 1), metricUnit("streak", 1), metricUnit("minutes", 90), metricUnit("points", 1)]).toEqual([
      "día", "días", "semana", "de mejor racha", "min", "punto",
    ]);
  });
});

describe("cabecera y promedio", () => {
  it("semana actual y cuenta regresiva", () => {
    expect(seasonWeek(TODAY, "2026-11-02", "2026-11-22")).toBe("Semana 2 de 3");
    // El lunes ya es la semana nueva; antes de empezar y después de terminar no se pasa.
    expect(seasonWeek("2026-11-08", "2026-11-02", "2026-11-22")).toBe("Semana 1 de 3");
    expect(seasonWeek("2026-11-09", "2026-11-02", "2026-11-22")).toBe("Semana 2 de 3");
    expect(seasonWeek("2026-10-20", "2026-11-02", "2026-11-22")).toBe("Semana 1 de 3");
    expect(seasonWeek("2026-12-25", "2026-11-02", "2026-11-22")).toBe("Semana 3 de 3");
    expect(countdown("2026-11-08", "2026-11-22")).toEqual({ value: "14", label: "días para el cierre" });
    expect(countdown("2026-11-21", "2026-11-22")).toEqual({ value: "1", label: "día para el cierre" });
    expect(countdown("2026-11-08", "2026-11-22", true)).toEqual({ value: "14", label: "días para la coronación" });
    expect(countdown("2026-11-22", "2026-11-22")).toEqual({ value: null, label: "Último día" });
  });
  it("con los puntos tapados dice a quién tenés arriba y a cuánto", () => {
    const [nacho, fede] = [viewRow({ id: "Nacho", rank: 2, points: 490 }, "Fede"), viewRow({ id: "Fede", rank: 3, points: 380 }, "Fede")];
    const view: StandingsView = { mode: "chase", revealed: false, sealed: false, totalWeeks: 3, me: fede, above: { row: nacho, gap: 110 }, rows: [fede, nacho], inactive: [] };
    expect(buildBoard({ view, weekKeys: WEEKS, closed: false, days: new Map() })?.above).toEqual({ userId: "Nacho", gap: 110 });
    expect(buildBoard({ view: { ...view, above: null }, weekKeys: WEEKS, closed: false, days: new Map() })?.above).toBeNull();
  });
  it("promedio del grupo", () => {
    expect(averagePoints(board(FIVE, "Fede").rows)).toBe(413);
    expect(averagePhrase(380, 413)).toBe("33 puntos menos que el promedio del grupo (413).");
    expect(averagePhrase(414, 413)).toBe("1 punto más que el promedio del grupo (413).");
    expect(averagePhrase(413, 413)).toBe("Justo en el promedio del grupo (413).");
  });
});
