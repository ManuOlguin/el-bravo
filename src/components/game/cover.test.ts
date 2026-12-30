import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COVER_COLORS, coverClass, coverFor, evenMuscles, figureFromMuscles, figureFromName } from "./cover";

const even = (...keys: string[]) => evenMuscles(keys);

describe("figureFromMuscles", () => {
  it.each([
    ["pecho, hombros y brazos", even("chest", "shoulders", "arms"), "push"],
    ["espalda y brazos, empatados", even("back", "arms"), "pull"],
    ["piernas y core, empatados", even("legs", "core"), "legs"],
    ["los seis grupos", even("chest", "back", "legs", "shoulders", "arms", "core"), "full"],
    ["piernas y espalda por mitades", even("legs", "back"), "full"],
    ["solo core", even("core"), "core"],
  ])("%s", (_, muscles, figure) => expect(figureFromMuscles(muscles)).toBe(figure));

  it("una familia con más de la mitad gana aunque haya de todo", () => {
    expect(figureFromMuscles([{ groupKey: "legs", weight: 12 }, { groupKey: "back", weight: 4 }, { groupKey: "core", weight: 3 }])).toBe("legs");
  });
  it("sin músculos conocidos no decide", () => {
    expect(figureFromMuscles([])).toBeNull();
    expect(figureFromMuscles([{ groupKey: "otro", weight: 5 }, { groupKey: "legs", weight: 0 }])).toBeNull();
  });
});

describe("figureFromName", () => {
  it.each([
    ["Día de Tirón", "pull"],
    ["Full body de piernas", "full"],
    ["Movilidad de cadera y hombros", "wave"],
    ["Glúteos y femorales", "legs"],
    ["Yoga suave", "wave"],
    ["HIIT 20", "cardio"],
    ["Lunes sin excusas", null],
  ])("%s", (name, figure) => expect(figureFromName(name)).toBe(figure));
});

describe("coverFor", () => {
  it("los músculos mandan sobre el nombre", () => {
    expect(coverFor({ id: "r1", name: "Día de espalda", muscles: even("legs") }).figure).toBe("legs");
  });
  it("renombrar no cambia la portada si hay músculos", () => {
    const muscles = even("chest", "shoulders");
    expect(coverFor({ id: "r1", name: "Empuje", muscles })).toEqual(coverFor({ id: "r1", name: "Lunes sin excusas", muscles }));
  });
  it("sin músculos usa el nombre y, si no dice nada, siempre la misma para ese id", () => {
    expect(coverFor({ id: "r1", name: "Remo y dominadas" }).figure).toBe("pull");
    expect(coverFor({ id: "r1", name: "Lunes" })).toEqual(coverFor({ id: "r1", name: "Martes" }));
  });
  it("reparte los cinco colores", () => {
    const seen = new Set(Array.from({ length: 60 }, (_, i) => coverFor({ id: `r${i}`, name: "x" }).color));
    expect([...seen].sort()).toEqual([...COVER_COLORS].sort());
  });
  it("cada color tiene su paleta en globals.css", () => {
    const css = readFileSync(path.resolve("app/globals.css"), "utf8");
    for (const color of COVER_COLORS) expect(css).toContain(`@utility ${coverClass[color]} {`);
  });
});
