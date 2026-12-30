import { describe, expect, it } from "vitest";
import { blocksStart, isStartHref } from "./start-guard";

const live = { routineId: "r1", name: "Empuje", setsDone: 6, setsTotal: 17 };

describe("isStartHref", () => {
  it.each(["/routines/r1/live", "/routines/borrada/live", "/workout/live"])("%s empieza un entrenamiento", (href) => expect(isStartHref(href)).toBe(true));
  it.each(["/routines/r1", "/routines/r1/edit", "/workout/new", "/workout/w1", "/routines/r1/live/x", null])("%s no", (href) => expect(isStartHref(href)).toBe(false));
});

describe("blocksStart", () => {
  it("sin entrenamiento en curso no bloquea nada", () => expect(blocksStart("/routines/r2/live", null, false)).toBe(false));
  it("con uno en curso bloquea empezar otra rutina y empezar en blanco", () => {
    expect(blocksStart("/routines/r2/live", live, false)).toBe(true);
    expect(blocksStart("/workout/live", live, false)).toBe(true);
  });
  it("en Inicio y en Rutinas bloquea también el de la rutina en curso", () => expect(blocksStart("/routines/r1/live", live, false)).toBe(true));
  it("en el detalle de la rutina en curso, el suyo sigue: ahí es \"Seguir\"", () => {
    expect(blocksStart("/routines/r1/live", live, true)).toBe(false);
    expect(blocksStart("/routines/r2/live", live, true)).toBe(true);
  });
  it("lo que no empieza nada nunca se bloquea", () => expect(blocksStart("/routines/r2", live, false)).toBe(false));
});
