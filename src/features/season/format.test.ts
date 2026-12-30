import { describe, it, expect } from "vitest";
import { daysBetween, formatHours, formatWeight, startsInLabel, timeLeftLabel, weekdayIndex } from "./format";

describe("format de temporada", () => {
  it("daysBetween cuenta días calendario", () => {
    expect(daysBetween("2026-11-01", "2026-11-01")).toBe(0);
    expect(daysBetween("2026-11-01", "2026-12-01")).toBe(30);
    expect(daysBetween("2026-11-05", "2026-11-01")).toBe(-4);
  });
  it("tiempo restante y faltante", () => {
    expect(timeLeftLabel("2026-11-10", "2026-11-10")).toBe("Último día");
    expect(timeLeftLabel("2026-11-10", "2026-11-11")).toBe("Queda 1 día");
    expect(timeLeftLabel("2026-11-10", "2026-11-20")).toBe("Quedan 10 días");
    expect(startsInLabel("2026-11-10", "2026-11-11")).toBe("Empieza mañana");
    expect(startsInLabel("2026-11-10", "2026-11-13")).toBe("Empieza en 3 días");
  });
  it("pesos con coma decimal", () => {
    expect(formatWeight(1.5)).toBe("×1,5");
    expect(formatWeight(2)).toBe("×2");
    expect(formatWeight(0.25)).toBe("×0,25");
  });
  it("días de la semana", () => {
    expect(weekdayIndex("2026-11-02")).toBe(0); // lunes
    expect(weekdayIndex("2026-11-08")).toBe(6); // domingo
  });
});

describe("formatHours", () => {
  it("nunca muestra más horas de las que hubo", () => {
    expect(formatHours(66 * 60 + 34)).toBe("66");
    expect(formatHours(11 * 60 + 30)).toBe("11");
    expect(formatHours(9 * 60 + 57)).toBe("9,9");
    expect(formatHours(9 * 60 + 30)).toBe("9,5");
    expect(formatHours(600)).toBe("10");
    expect(formatHours(1234 * 60 + 59)).toBe(new Intl.NumberFormat("es-AR").format(1234));
    expect(formatHours(0)).toBe("0");
  });
});

