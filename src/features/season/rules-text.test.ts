import { describe, expect, it } from "vitest";
import { awardRules, categoryRules, dayNote, dayTable, ruleItems } from "./rules-text";
import { DEFAULT_RULES } from "./types";

/** Lunes a domingo: ninguna semana cortada. */
const FULL = { startDate: "2026-11-02", endDate: "2026-11-29" };
const goalNote = (dates: { startDate: string; endDate: string }, weeklyGoal = 3) => ruleItems({ ...DEFAULT_RULES, weeklyGoal }, dates)[1].note;

describe("reglas en palabras", () => {
  it("con las reglas estándar", () => {
    expect(ruleItems(DEFAULT_RULES, FULL)).toEqual([
      { title: "Cada día que entrenás", value: "10 pts", note: "Más un extra por el tiempo, que crece cada vez menos: 30 min suman 10 más; 1 h, 16; 2 h, 23." },
      { title: "Semana cumplida (3 días)", value: "+20 pts", note: "Se cuenta en días, no en entrenamientos." },
      { title: "Bono de temporada: semanas cumplidas", value: "+5 a +25", note: "Crece con cada semana cumplida seguida, desde la segunda: +5, +10, +15… hasta +25." },
      { title: "Bono de temporada: semanas activas", value: "+2 a +10", note: "Crece con cada semana seguida con al menos un día, desde la segunda: +2, +4, +6… hasta +10." },
    ]);
  });
  it("sin bonos no se nombran, y no hay ejemplo por debajo del mínimo", () => {
    const items = ruleItems({ ...DEFAULT_RULES, weeklyGoal: 1, minDailyMinutes: 45, streakBonusStep: 0, activeStreakBonusStep: 0 }, FULL);
    expect(items.map((i) => i.title)).toEqual(["Cada día que entrenás", "Semana cumplida (1 día)"]);
    expect(items[0].note).toBe("Más un extra por el tiempo, que crece cada vez menos: 1 h suman 16 más; 2 h, 23.");
  });
  it("sin puntos por tiempo, lo dice", () => {
    expect(ruleItems({ ...DEFAULT_RULES, timePointsFactor: 0 }, FULL)[0].note).toBe("El tiempo no suma extra.");
  });
  it("en una semana cortada alcanza con los días que entran", () => {
    expect(goalNote(FULL)).toBe("Se cuenta en días, no en entrenamientos.");
    expect(goalNote({ startDate: "2026-11-07", endDate: "2026-11-29" })).toBe("Se cuenta en días, no en entrenamientos. La primera semana es más corta: alcanza con 2 días.");
    expect(goalNote({ startDate: "2026-11-02", endDate: "2026-11-30" })).toBe("Se cuenta en días, no en entrenamientos. La última semana es más corta: alcanza con 1 día.");
    expect(goalNote({ startDate: "2026-11-07", endDate: "2026-11-30" })).toBe("Se cuenta en días, no en entrenamientos. La primera semana es más corta: alcanza con 2 días. La última semana es más corta: alcanza con 1 día.");
    // Una sola semana, y una cortada donde el objetivo igual entra.
    expect(goalNote({ startDate: "2026-11-06", endDate: "2026-11-07" })).toBe("Se cuenta en días, no en entrenamientos. La temporada dura menos de una semana: alcanza con 2 días.");
    expect(goalNote({ startDate: "2026-11-05", endDate: "2026-11-29" })).toBe("Se cuenta en días, no en entrenamientos.");
  });
  it("el bono de racha se cuenta como lo cuenta el motor", () => {
    const streak = (streakBonusStep: number, streakBonusCap: number) => ruleItems({ ...DEFAULT_RULES, streakBonusStep, streakBonusCap, activeStreakBonusStep: 0 }, FULL)[2];
    expect(streak(5, 10)).toMatchObject({ value: "+5 a +10", note: "Crece con cada semana cumplida seguida, desde la segunda: +5, +10." });
    expect(streak(10, 25)).toMatchObject({ value: "+10 a +25", note: "Crece con cada semana cumplida seguida, desde la segunda: +10, +20, +25." });
    expect(streak(30, 25)).toMatchObject({ value: "+25", note: "Por cada semana cumplida seguida, desde la segunda." });
    expect(streak(5, 0)).toBeUndefined();
  });
  it("tu día en puntos", () => {
    expect(dayTable(DEFAULT_RULES)).toEqual([
      { label: "30 min", points: 20 }, { label: "45 min", points: 23 }, { label: "1 h", points: 26 }, { label: "2 h", points: 33 }, { label: "3 h", points: 38 },
    ]);
    expect(dayNote(DEFAULT_RULES)).toBe("Las actividades del mismo día se suman. Un día cuenta desde los 20 min y suma hasta 4 h. Dos días de 30 min (40) valen más que uno de 3 h (38).");
    expect(dayNote({ ...DEFAULT_RULES, dayBasePoints: 0 })).toBe("Las actividades del mismo día se suman. Un día cuenta desde los 20 min y suma hasta 4 h.");
  });
  it("actividades que cuentan, con su peso, y las que no", () => {
    const r = categoryRules([{ id: "a", name: "Fuerza", weight: 1 }, { id: "b", name: "Yoga", weight: 0.75 }, { id: "c", name: "Surf", weight: 0 }], ["Fuerza", "Yoga", "Surf", "Esquí"]);
    expect(r).toEqual({ counted: [{ id: "a", name: "Fuerza", weight: null }, { id: "b", name: "Yoga", weight: "×0,75: 1 h vale 45 min" }], excluded: ["Surf", "Esquí"], total: 4 });
  });
  it("una que cuenta y ya no está en el catálogo también suma al total", () => {
    const r = categoryRules([{ id: "a", name: "Fuerza", weight: 1 }, { id: "b", name: "Vieja", weight: 1 }], ["Fuerza"]);
    expect([r.counted.length, r.total, r.excluded]).toEqual([2, 2, []]);
  });
  it("los premios se nombran siempre; sin puntos son de honor", () => {
    expect(awardRules([{ awardType: "most_days", bonusPoints: 10 }, { awardType: "best_streak", bonusPoints: 0 }, { awardType: "ghost", bonusPoints: 5 }]).map((a) => [a.name, a.points])).toEqual([["El más constante", 10], ["Racha de hierro", 0], ["El Fantasma", 0]]);
    // `null`: la temporada no muestra cuántos puntos da. Se nombra igual, y no dice "de honor".
    expect(awardRules([{ awardType: "most_days", bonusPoints: null }]).map((a) => [a.name, a.points])).toEqual([["El más constante", null]]);
    expect(awardRules([{ awardType: "ghost", bonusPoints: 0 }])[0].description).toBe("El que menos días entrenó");
  });
});
