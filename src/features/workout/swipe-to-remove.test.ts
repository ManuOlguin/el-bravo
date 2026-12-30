import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SwipeToRemove } from "./SwipeToRemove";

const row = (onRemove: (() => void) | null) => html(h(SwipeToRemove, { label: "la serie 3 de Press", onRemove, children: "fila" }));

describe("deslizar para quitar, en reposo", () => {
  it("el botón no existe: ni foco ni lector de pantalla", () => expect(row(() => {})).not.toContain("Borrar"));
  it("nada recorta la fila: los aros de foco se ven enteros", () => expect(row(() => {})).not.toContain("overflow-clip"));
  it("la página sigue corriendo para arriba y para abajo, y agrandando con dos dedos", () => expect(row(() => {})).toMatch(/touch-pan-y touch-pinch-zoom/));
  it("la que no se puede quitar no toma el dedo", () => expect(row(null)).not.toContain("touch-pan-y"));
});
