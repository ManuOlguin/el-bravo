import { describe, expect, it } from "vitest";
import { dayLabel, streakLabel, weekDaysView, weekMarks, weekStripLabel, weekTicksLabel } from "./week";

const week = [2, 0, 1, 0, 0, 0, 0].map((count, i) => ({ date: `2026-12-${21 + i}`, count }));

describe("weekDaysView", () => {
  it("dice qué pasó cada día", () => {
    expect(weekDaysView(week, "2026-12-24").map((d) => d.state)).toEqual(["trained", "rest", "trained", "today", "future", "future", "future"]);
  });
  it("hoy, si ya entrenaste", () => {
    expect(weekDaysView(week, "2026-12-23")[2]).toEqual({ letter: "M", name: "Miércoles", state: "today-done", count: 1 });
  });
  it("se lee entero, con el doble turno", () => {
    const [monday, tuesday] = weekDaysView(week, "2026-12-24");
    expect(dayLabel(monday)).toBe("Lunes: entrenaste 2 veces");
    expect(dayLabel(tuesday)).toBe("Martes: no entrenaste");
  });
});

describe("weekMarks", () => {
  it("la última empezada está en curso y las que faltan, por venir", () => {
    expect(weekMarks({ weeksMet: [true, false, false], totalWeeks: 5 })).toEqual(["met", "missed", "current", "future", "future"]);
  });
  it("si la semana en curso ya se cumplió, está cumplida", () => {
    expect(weekMarks({ weeksMet: [false, true], totalWeeks: 2 })).toEqual(["missed", "met"]);
  });
  it("con la temporada terminada no queda ninguna en curso", () => {
    expect(weekMarks({ weeksMet: [true, false], totalWeeks: 2, closed: true })).toEqual(["met", "missed"]);
  });
  it("sin empezar, todas por venir", () => {
    expect(weekMarks({ weeksMet: [], totalWeeks: 2 })).toEqual(["future", "future"]);
  });
});

describe("textos", () => {
  it("tira, rayitas y racha", () => {
    expect(weekStripLabel(["met", "missed", "current", "future"])).toBe("Semanas: 1, cumplida; 2, no cumplida; 3, en curso; 4, por venir");
    expect(weekTicksLabel(2, 3)).toBe("2 de 3 días esta semana");
    expect(streakLabel(1)).toBe("semana seguida");
    expect(streakLabel(6)).toBe("semanas seguidas");
  });
});
