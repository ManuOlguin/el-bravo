import { describe, expect, it } from "vitest";
import { homeReason, posterFacts, rowDetail, tileDetail, type HomeRoutine } from "./routines";

const TODAY = "2026-11-10";
const r = (id: string, uses: number, lastUsedOn: string | null, extra: Partial<HomeRoutine> = {}): HomeRoutine => ({
  id, name: id, exerciseCount: 5, muscles: [], uses, lastUsedOn, usualMinutes: lastUsedOn ? 58 : null, copiedFrom: null, ...extra,
});

describe("textos", () => {
  it("afiche, ficha y fila", () => {
    const p = r("piernas", 3, "2026-11-01", { usualMinutes: 70 });
    expect(homeReason(p, null, TODAY)).toBe("Te toca, fue hace 9 días");
    expect(homeReason(p, { setsDone: 7, setsTotal: 17 }, TODAY)).toBe("En curso, 7 de 17 series");
    expect(posterFacts(p)).toEqual(["5 ejercicios", "1 h 10 min"]);
    expect(tileDetail(p, TODAY)).toBe("Hace 9 días");
    expect(rowDetail(p, TODAY)).toBe("Hace 9 días, 1 h 10 min");
  });
  it("una copiada que ya hiciste dice hace cuánto, no de quién es", () => {
    const done = r("x", 1, "2026-11-04", { copiedFrom: "Flor" });
    expect([homeReason(done, null, TODAY), tileDetail(done, TODAY), rowDetail(done, TODAY)]).toEqual(["Te toca, fue hace 6 días", "Hace 6 días", "Hace 6 días, 58 min"]);
  });
  it("una que nunca hiciste", () => {
    const copied = r("x", 0, null, { copiedFrom: "Flor", exerciseCount: 1 });
    expect([homeReason(copied, null, TODAY), rowDetail(copied, TODAY)]).toEqual(["Copiada de Flor", "Copiada de Flor"]);
    expect([homeReason(r("x", 0, null), null, TODAY), tileDetail(r("x", 0, null), TODAY)]).toEqual(["Todavía no la hiciste", "Todavía no la hiciste"]);
    expect(posterFacts(copied)).toEqual(["1 ejercicio"]);
  });
});
