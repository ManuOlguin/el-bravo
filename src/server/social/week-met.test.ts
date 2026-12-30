import { describe, expect, it } from "vitest";
import { weekMetActivityId } from "./week-met";

const TZ = "America/Argentina/Buenos_Aires";
const a = (id: string, iso: string) => ({ id, startedAt: new Date(iso) });

describe("weekMetActivityId", () => {
  it("el primero del día que completa el objetivo, sin importar el orden", () => {
    const list = [a("mie2", "2026-11-04T22:00:00Z"), a("mie1", "2026-11-04T12:00:00Z"), a("lun", "2026-11-02T12:00:00Z"), a("vie", "2026-11-06T12:00:00Z")];
    expect(weekMetActivityId(list, 2, TZ, true)).toBe("mie1");
    expect(weekMetActivityId(list, 3, TZ, true)).toBe("vie");
  });
  it("varios el mismo día no cumplen la semana", () => {
    expect(weekMetActivityId([a("x", "2026-11-02T12:00:00Z"), a("y", "2026-11-02T20:00:00Z")], 2, TZ, true)).toBeNull();
  });
  it("antes del corte cuentan entrenamientos: dos el mismo día cumplen", () => {
    expect(weekMetActivityId([a("x", "2026-11-02T12:00:00Z"), a("y", "2026-11-02T20:00:00Z")], 2, TZ, false)).toBe("y");
  });
});
