import { describe, it, expect } from "vitest";
import { formatKg, formatSeconds, formatVolume, KIND_HINT, restLabel, restSummary, setFullText, setLabels, setText, shortDate, whenText, agoText } from "./format";

describe("format", () => {
  it("numera solo las series normales y usa W/D/F para las especiales", () => {
    expect(setLabels([{ kind: "warmup" }, { kind: "normal" }, { kind: "normal" }, { kind: "drop" }, { kind: "failure" }])).toEqual(["W", "1", "2", "D", "F"]);
  });

  it("formatea series anteriores de forma compacta", () => {
    expect(setText({ reps: 10, weightKg: 40, durationSeconds: null })).toBe("40×10");
    expect(setText({ reps: 8, weightKg: 42.5, durationSeconds: null })).toBe("42,5×8");
    expect(setText({ reps: 12, weightKg: null, durationSeconds: null })).toBe("×12");
    expect(setText({ reps: null, weightKg: null, durationSeconds: 45 })).toBe("45 s");
    expect(setText({ reps: null, weightKg: 10, durationSeconds: 90 })).toBe("10 kg · 1:30 min");
  });

  it("formatea segundos, volumen y descanso", () => {
    expect(formatSeconds(120)).toBe("2 min");
    expect(formatKg(40)).toBe("40");
    expect(formatVolume(12345.6)).toBe("12.346 kg");
    expect(restLabel(90)).toBe("Descanso: 1:30 min");
    expect(restLabel(0)).toBe("Sin descanso");
  });

  it("aproximación y dropset: etiqueta y texto", () => {
    expect(setLabels([{ kind: "approach" }, { kind: "normal" }, { kind: "drop" }])).toEqual(["A", "1", "D"]);
    expect(setText({ reps: 8, durationSeconds: null, weightKg: 80, drops: [{ reps: 6, durationSeconds: null, weightKg: 60 }] })).toBe("80×8 → 60×6");
  });
});

describe("fechas y descanso", () => {
  it("fecha corta, con el año solo si no es el actual", () => {
    expect(shortDate("2026-12-08", "2026-12-26")).toBe("8 dic");
    expect(shortDate("2025-01-31", "2026-12-26")).toBe("31 ene 2025");
  });
  it("sin descanso definido muestra el que se va a usar; 0 es sin descanso", () => {
    expect(restSummary(null, "live")).toBe("Descanso 1:30");
    expect(restSummary(null, "log")).toBe("Descanso sin definir");
    expect(restSummary(0, "live")).toBe("Sin descanso");
    expect(restSummary(60, "plan")).toBe("Descanso 1 min");
  });
});

it("serie en palabras, para el detalle y el historial", () => {
  const s = { reps: null, durationSeconds: null, weightKg: null };
  expect(setFullText({ ...s, reps: 8, weightKg: 62.5 })).toBe("62,5 kg × 8");
  expect(setFullText({ ...s, reps: 10 })).toBe("10 reps");
  expect(setFullText({ ...s, durationSeconds: 45 })).toBe("45 s");
  expect(setFullText({ ...s, reps: 8, weightKg: 80, drops: [{ ...s, reps: 6, weightKg: 60 }] })).toBe("80 kg × 8 → 60 kg × 6");
});

it("cuándo fue: hoy, ayer, el día de esta semana o la fecha", () => {
  const tz = "America/Argentina/Buenos_Aires";
  const now = new Date("2026-12-28T15:00:00Z"); // lunes 28, 12:00
  expect(whenText(new Date("2026-12-28T11:10:00Z"), tz, now)).toBe("hoy, 8:10");
  expect(whenText(new Date("2026-12-28T01:40:00Z"), tz, now)).toBe("ayer, 22:40");
  expect(whenText(new Date("2026-12-23T21:30:00Z"), tz, now)).toBe("miércoles, 18:30");
  expect(whenText(new Date("2026-12-21T21:30:00Z"), tz, now)).toBe("21 dic, 18:30");
  expect(whenText(new Date("2025-12-08T21:30:00Z"), tz, now)).toBe("8 dic 2025, 18:30");
});

it("hace cuánto se usó una rutina", () => {
  expect(agoText("2026-12-28", "2026-12-28")).toBe("hoy");
  expect(agoText("2026-12-27", "2026-12-28")).toBe("ayer");
  expect(agoText("2026-12-25", "2026-12-28")).toBe("hace 3 días");
  expect(agoText("2026-11-08", "2026-12-28")).toBe("8 nov");
});

it("en vivo, la hoja del tipo de serie dice qué es el calentamiento", () => {
  expect(KIND_HINT.warmup).toBe("Liviana, para entrar en calor.");
});
