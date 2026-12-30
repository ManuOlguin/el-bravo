import { describe, expect, it } from "vitest";
import { SCORE_REASON } from "@/src/server/scoring/compute";
import { sumLine, weekLines, type WeekEntry } from "./week-account";

const workout = (day: string, label: string, minutes: number, points: number, reason: string | null = null): WeekEntry => ({ kind: "workout", points, reason, detail: null, activity: { day, label, minutes } });

describe("tus puntos de la semana", () => {
  const lines = weekLines(
    [
      { kind: "active_streak", points: 6, reason: null, detail: { activeStreak: 4 }, activity: null },
      { kind: "weekly_goal", points: 20, reason: null, detail: { days: 3, target: 3 }, activity: null },
      workout("2026-11-07", "Caminata", 15, 0, SCORE_REASON.shortDay(20)),
      workout("2026-11-04", "Fuerza", 62, 26),
      workout("2026-11-02", "Fuerza", 58, 26),
      workout("2026-11-05", "Surf", 60, 0, SCORE_REASON.category),
    ],
    20
  );
  it("entrenamientos por día y después los bonos", () => {
    expect(lines).toEqual([
      { label: "Lunes · Fuerza, 58 min", points: 26, note: null },
      { label: "Miércoles · Fuerza, 1 h 2 min", points: 26, note: null },
      { label: "Jueves · Surf, 1 h", points: 0, note: "Esta actividad no cuenta en la temporada" },
      { label: "Sábado · Caminata, 15 min", points: 0, note: "No llegó al mínimo de 20 min" },
      { label: "Semana cumplida", points: 20, note: null },
      { label: "Bono de temporada: 4 semanas activas", points: 6, note: null },
    ]);
  });
  it("el bono dice su racha, en el orden en que se suman", () => {
    const e = (kind: WeekEntry["kind"], points: number, detail: unknown = null): WeekEntry => ({ kind, points, reason: null, detail, activity: null });
    expect(weekLines([e("adjustment", -5), e("award", 25), e("active_streak", 2, { activeStreak: 2 }), e("streak", 10, { streak: 3 }), e("weekly_goal", 20), e("streak", 0, { streak: 1 })], 20)).toEqual([
      { label: "Semana cumplida", points: 20, note: null },
      { label: "Bono de temporada: 3 semanas cumplidas", points: 10, note: null },
      { label: "Bono de temporada: 2 semanas activas", points: 2, note: null },
      { label: "Premio", points: 25, note: null },
      { label: "Ajuste", points: -5, note: null },
    ]);
  });
  it("la suma no nombra los ceros", () => {
    expect(sumLine(lines)).toBe("26 + 26 + 20 + 6 = 78");
    expect(sumLine(lines.slice(0, 1))).toBeNull();
  });
});
