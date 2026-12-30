import { expect, it } from "vitest";
import { gainedWith, pointsNote, workoutPoints, type WeekEntry } from "./points-breakdown";

const w = (activityId: string, day: string, points: number, startedAtMs = 0): WeekEntry => ({ kind: "workout", activityId, points, day, startedAtMs, target: null });
const bonus = (kind: "weekly_goal" | "streak" | "active_streak", points: number, target: number | null = null): WeekEntry => ({
  kind, activityId: null, points, day: null, startedAtMs: null, target,
});
const week = [w("lun", "2026-12-21", 24), w("mie", "2026-12-23", 20), w("dom", "2026-12-27", 26), bonus("weekly_goal", 20, 3), bonus("streak", 15), bonus("active_streak", 4)];
const points = (activityId: string, entries: WeekEntry[]) => workoutPoints({ activityId, entries, dayBasePoints: 10, durationLabel: "1 h 04" });

it("el que cumple la semana dice lo suyo, y aparte la semana y el bono", () => {
  expect(points("dom", week)).toEqual({
    total: 26,
    rows: [
      { label: "El día", points: 10 },
      { label: "1 h 04", points: 16 },
    ],
    week: { met: true, points: 20, bonus: 15 },
  });
});
it("el primero de la semana lleva la racha activa; los del medio, solo lo suyo", () => {
  expect(points("lun", week)).toMatchObject({ total: 24, week: { met: false, points: 0, bonus: 4 } });
  expect(points("mie", week).week).toBeNull();
  expect(points("mie", week).rows).toEqual([{ label: "El día", points: 10 }, { label: "1 h 04", points: 10 }]);
});
it("la suma de todos los entrenamientos, con lo que consiguieron, da la suma de todos los renglones", () => {
  expect(["lun", "mie", "dom"].reduce((n, id) => n + gainedWith(points(id, week)), 0)).toBe(week.reduce((n, e) => n + e.points, 0));
});
it("dos en el mismo día: el segundo solo suma tiempo y no se lleva la semana", () => {
  const entries = [...week, w("dom2", "2026-12-27", 5, 1)];
  expect(points("dom2", entries)).toEqual({ total: 5, rows: [{ label: "1 h 04", points: 5 }], week: null });
  expect(gainedWith(points("dom", entries))).toBe(61);
});
it("no sumó: total 0 y sin renglones", () => {
  expect(points("x", [w("x", "2026-12-21", 0)])).toEqual({ total: 0, rows: [], week: null });
});

it("por qué sumó poco o nada, al dueño", () => {
  const p = { seasonId: "s", seasonName: "Verano", groupId: "g", groupName: "G", total: 5, rows: [], week: null, reason: null, sharedDay: false, dayMinutes: 60, minDailyMinutes: 20 };
  expect(pointsNote(p)).toBeNull();
  expect(pointsNote({ ...p, sharedDay: true })).toBe("Se sumó al tiempo de tu día.");
  expect(pointsNote({ ...p, total: 0 })).toBe("Ese día ya habías llegado al tope.");
  expect(pointsNote({ ...p, total: 0, dayMinutes: 15 })).toBe("El día todavía no llega a 20 minutos.");
  expect(pointsNote({ ...p, total: 0, dayMinutes: null })).toBe("Esta actividad no cuenta en Verano.");
});
