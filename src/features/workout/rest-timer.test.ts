import { describe, it, expect } from "vitest";
import { adjustRest, formatClock, freezeRest, isFrozen, remaining, restFor, restLeft, thawRest } from "./rest-timer";

describe("remaining", () => {
  it("cuenta hacia atrás en segundos enteros (redondeando hacia arriba)", () => {
    expect(remaining(1_000, 90, 1_000)).toBe(90);
    expect(remaining(1_000, 90, 1_001)).toBe(90);
    expect(remaining(1_000, 90, 2_000)).toBe(89);
    expect(remaining(1_000, 90, 90_500)).toBe(1);
  });

  it("nunca es negativo", () => {
    expect(remaining(0, 60, 60_000)).toBe(0);
    expect(remaining(0, 60, 999_999)).toBe(0);
  });
});

describe("adjustRest", () => {
  it("suma o resta sin bajar de 0 ni pasar de 1 h", () => {
    expect(adjustRest(90, 15)).toBe(105);
    expect(adjustRest(10, -15)).toBe(0);
    expect(adjustRest(3590, 15)).toBe(3600);
  });
});

describe("formatClock", () => {
  it("muestra m:ss", () => {
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(5)).toBe("0:05");
    expect(formatClock(90)).toBe("1:30");
    expect(formatClock(605)).toBe("10:05");
  });

  it("con horas muestra h:mm:ss", () => {
    expect(formatClock(3725)).toBe("1:02:05");
  });
});

describe("restFor", () => {
  it("usa el descanso de la serie, si no el del ejercicio y si no 90 s", () => {
    expect(restFor({ restSeconds: 45 }, { restSeconds: 120 })).toBe(45);
    expect(restFor({ restSeconds: null }, { restSeconds: 120 })).toBe(120);
    expect(restFor({ restSeconds: null }, { restSeconds: null })).toBe(90);
    expect(restFor({ restSeconds: 0 }, { restSeconds: 120 })).toBe(0);
  });
});

describe("descanso frenado (entrenamiento en pausa)", () => {
  const T0 = 1_000_000;
  const timer = { id: T0, startMs: T0, totalS: 90 };

  it("al frenar guarda los segundos que quedaban y deja de correr", () => {
    const frozen = freezeRest(timer, T0 + 45_000);
    expect(frozen).toEqual({ ...timer, frozenLeftS: 45 });
    expect(isFrozen(frozen)).toBe(true);
    expect(restLeft(frozen, T0 + 10 * 60_000)).toBe(45);
    expect(freezeRest(frozen, T0 + 60_000)).toBe(frozen);
  });

  it("al seguir faltan los mismos segundos, y la barra sigue desde donde estaba", () => {
    const later = T0 + 10 * 60_000;
    const thawed = thawRest(freezeRest(timer, T0 + 45_000), later);
    expect(thawed).toEqual({ id: T0, startMs: later - 45_000, totalS: 90 });
    expect(restLeft(thawed!, later)).toBe(45);
    expect(restLeft(thawed!, later + 45_000)).toBe(0);
  });

  it("si ya había terminado al frenar, al seguir no queda descanso", () => {
    expect(thawRest(freezeRest(timer, T0 + 95_000), T0 + 200_000)).toBeNull();
  });

  it("seguir uno que no estaba frenado lo deja igual", () => expect(thawRest(timer, T0 + 5_000)).toBe(timer));
});
