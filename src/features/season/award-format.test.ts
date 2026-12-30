import { describe, expect, it } from "vitest";
import { formatAwardValue } from "./award-format";
import { SEASON_AWARD_INFO, SEASON_AWARD_TYPES } from "@/src/server/scoring/awards";

describe("formatAwardValue", () => {
  it("usa la unidad del premio", () => {
    expect(formatAwardValue("most_days", 14)).toBe("14 días");
    expect(formatAwardValue("most_days", 1)).toBe("1 día");
    expect(formatAwardValue("running", 80)).toBe("1 h 20 min");
    expect(formatAwardValue("volume", 12400)).toBe("12.400 kg");
  });
});

it("de a uno, cada unidad en singular", () => {
  const one = SEASON_AWARD_TYPES.filter((t) => !SEASON_AWARD_INFO[t].format).map((t) => formatAwardValue(t, 1));
  expect([...new Set(one)].sort()).toEqual(["1 categoría", "1 día", "1 entrenamiento", "1 foto", "1 lunes", "1 reacción", "1 semana", "1 serie", "1 sesión"]);
});
