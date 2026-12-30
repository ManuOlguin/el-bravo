import { describe, expect, it } from "vitest";
import { dueRoutines, nextRoutine } from "./next";

const today = "2026-12-28";
const r = (id: string, uses: number, lastUsedOn: string | null) => ({ id, uses, lastUsedOn });
const ids = (list: { id: string }[]) => list.map((x) => x.id);

describe("la rutina que toca", () => {
  it("entre las tres más usadas, la que hace más que no hacés", () => {
    const all = [r("tiron", 9, "2026-12-24"), r("empuje", 8, "2026-12-22"), r("piernas", 7, "2026-12-19"), r("vieja", 1, "2026-01-01")];
    expect(ids(dueRoutines(all, today))).toEqual(["piernas", "empuje", "tiron"]);
    expect(nextRoutine(all, today)?.id).toBe("piernas");
    expect(all[0].id).toBe("tiron");
  });
  it("las que nunca hiciste van después, y la de hoy al final", () => {
    expect(ids(dueRoutines([r("hoy", 9, today), r("nueva", 0, null), r("empuje", 8, "2026-12-22")], today))).toEqual(["empuje", "nueva", "hoy"]);
  });
  it("a igual uso decide el orden de la lista", () => {
    expect(ids(dueRoutines([r("a", 0, null), r("b", 0, null), r("c", 0, null), r("d", 0, null)], today))).toEqual(["a", "b", "c"]);
  });
  it("sin rutinas, ninguna", () => expect(nextRoutine([], today)).toBeNull());
});
