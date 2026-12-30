import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SetKindSheet } from "./SetKindSheet";
import { SetSheetBody } from "./SetSheetBody";

const noop = () => {};

describe("la hoja de una serie", () => {
  it("quitar es un botón de peligro y va antes que los tipos", () => {
    const out = html(h(SetKindSheet, { open: false, title: "Serie 3 · Press", value: "normal", onPick: noop, onRemove: noop, onClose: noop }));
    const order = ["Quitar esta serie", "Tipo de serie", "Normal", "Al fallo (F)"].map((t) => out.indexOf(t));
    expect(order.every((at) => at > 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(out).toMatch(/<button[^>]*key-danger[^>]*>(?:(?!<\/button>).)*Quitar esta serie/);
  });
  it("si no se puede quitar, en ese lugar dice por qué", () => {
    const out = html(h(SetSheetBody, { onRemove: null, children: "tipos" }));
    expect(out).not.toContain("<button");
    expect(out.indexOf("Es la única serie. Para sacarla, quitá el ejercicio.")).toBeLessThan(out.indexOf("Tipo de serie"));
  });
});
