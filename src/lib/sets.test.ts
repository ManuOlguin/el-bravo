import { describe, expect, it } from "vitest";
import { parseDrops, setVolumeKg } from "./sets";

const step = (reps: number | null, weightKg: number | null) => ({ reps, durationSeconds: null, weightKg });

describe("parseDrops", () => {
  it("null, basura o una lista mal formada → []", () => {
    for (const v of [null, undefined, "x", {}, [{ reps: "a" }]]) expect(parseDrops(v)).toEqual([]);
  });
  it("devuelve las bajadas válidas y corta en 8", () => {
    expect(parseDrops([step(6, 60)])).toEqual([step(6, 60)]);
    expect(parseDrops(Array.from({ length: 12 }, () => step(6, 60)))).toHaveLength(8);
  });
});

describe("setVolumeKg", () => {
  it("suma el primer escalón y todas las bajadas", () => {
    expect(setVolumeKg({ reps: 8, weightKg: 80, drops: [step(6, 60), step(10, 40)] })).toBe(8 * 80 + 6 * 60 + 10 * 40);
  });
  it("sin peso o sin reps no suma; sin bajadas es lo de siempre", () => {
    expect(setVolumeKg({ reps: 8, weightKg: null, drops: [step(null, 60)] })).toBe(0);
    expect(setVolumeKg({ reps: 8, weightKg: 80 })).toBe(640);
    expect(setVolumeKg({ reps: 8, weightKg: 80, drops: null })).toBe(640);
  });
});
