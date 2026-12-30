import { describe, expect, it } from "vitest";
import { formatHours, formatKg } from "./format";

describe("formatos", () => {
  it("horas y kilos", () => {
    expect(formatHours(45)).toBe("45 min");
    expect(formatHours(90)).toBe("1,5 h");
    expect(formatHours(600)).toBe("10 h");
    expect(formatKg(1234)).toBe("1234 kg".replace("1234", new Intl.NumberFormat("es-AR").format(1234)));
    expect(formatKg(12_340)).toBe("12,3 t");
  });
});
