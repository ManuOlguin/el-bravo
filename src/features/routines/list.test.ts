import { describe, expect, it } from "vitest";
import { agoLabel, capitalize, orderRoutines, posterReason } from "./list";

const today = "2026-12-28";
const r = (id: string, uses: number, lastUsedOn: string | null) => ({ id, uses, lastUsedOn });
const ids = (list: { id: string }[]) => list.map((x) => x.id);

describe("lista de rutinas", () => {
  it("hace cuánto", () => {
    expect(["2026-12-28", "2026-12-27", "2026-12-19", "2025-12-28", null].map((d) => agoLabel(d, today))).toEqual([
      "hoy", "ayer", "hace 9 días", "hace 365 días", "todavía no la hiciste",
    ]);
  });
  it("una fecha futura (otra zona horaria) cuenta como hoy", () => expect(agoLabel("2026-12-29", today)).toBe("hoy"));
  it("orden: la que toca, la más vieja, las nuevas y al final la de hoy", () => {
    const list = [r("hoy", 9, today), r("seis", 8, "2026-12-22"), r("nueve", 5, "2026-12-19"), r("vieja", 1, "2026-01-01"), r("nueva", 0, null)];
    expect(ids(orderRoutines(list, null, today))).toEqual(["nueve", "vieja", "seis", "nueva", "hoy"]);
    expect(ids(orderRoutines(list, "hoy", today))).toEqual(["hoy", "nueve", "vieja", "seis", "nueva"]);
    expect(list[0].id).toBe("hoy");
  });
  it("sin usos respeta el orden en que vienen", () => expect(ids(orderRoutines([r("a", 0, null), r("b", 0, null)], null, today))).toEqual(["a", "b"]));
  it("motivo del afiche", () => {
    expect(posterReason(r("a", 1, "2026-12-19"), null, today)).toBe("Te toca, fue hace 9 días");
    expect(posterReason(r("a", 1, today), null, today)).toBe("Hoy");
    expect(posterReason(r("a", 0, null), null, today)).toBe("Todavía no la hiciste");
    expect(posterReason(r("a", 1, "2026-12-19"), { setsDone: 7, setsTotal: 17 }, today)).toBe("En curso, 7 de 17 series");
  });
  it("mayúscula", () => expect(capitalize("hace 6 días")).toBe("Hace 6 días"));
});
