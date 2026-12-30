import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { orderItems, type ActionMenuItem } from "./ActionMenu";
import { Sheet } from "./Sheet";
import { SheetOption } from "./SheetOption";

const noop = () => {};

describe("Sheet", () => {
  it("el título nombra el diálogo y hay un botón para cerrar", () => {
    const out = html(h(Sheet, { open: false, onClose: noop, title: "Opciones", children: "x" }));
    const id = out.match(/aria-labelledby="([^"]+)"/)![1];
    expect(out).toContain(`<h2 id="${id}"`);
    expect(out).toContain('aria-label="Cerrar"');
  });
});

describe("SheetOption", () => {
  it("la elegida se dice con aria y con un tilde; una acción no lleva aria-pressed", () => {
    const on = html(h(SheetOption, { selected: true, children: "Todos" }));
    expect(on).toContain('aria-pressed="true"');
    expect(on).toContain("<svg");
    expect(html(h(SheetOption, { children: "Editar" }))).not.toContain("aria-pressed");
  });
  it("con href es un link; deshabilitada, no", () => {
    expect(html(h(SheetOption, { href: "/x", children: "Ir" }))).toMatch(/^<a /);
    expect(html(h(SheetOption, { href: "/x", disabled: true, children: "Ir" }))).toMatch(/^<button[^>]*disabled/);
  });
});

describe("orderItems", () => {
  it("lo que borra va último, sin cambiar el resto", () => {
    const item = (id: string, danger = false): ActionMenuItem => ({ id, label: id, danger, onSelect: noop });
    expect(orderItems([item("borrar", true), item("editar"), item("duplicar")]).map((i) => i.id)).toEqual(["editar", "duplicar", "borrar"]);
  });
});
