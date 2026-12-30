import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Card, CardHeader } from "./Card";
import { EmptyState } from "./EmptyState";
import { InlineNotice } from "./InlineNotice";
import { ListRow } from "./ListRow";
import { SearchInput } from "./SearchInput";
import { NumberInput } from "./form";

const noop = () => {};

/** Con la letra del teléfono al 200 %, 1rem son 32 px: un mínimo en rem se sale de la tarjeta y un relleno en rem se come el campo. */
describe("con la letra grande", () => {
  it("el texto nunca pide más ancho que el que hay", () => {
    const pieces = [
      h(EmptyState, { title: "Todavía no tenés rutinas" }),
      h(InlineNotice, { children: "No se guardó" }),
      h(ListRow, { title: "Nacho Gil" }),
      h(Card, { title: "Tu semana", right: "2 de 3" }),
      h(CardHeader, { title: "Temporada de verano", action: "Activa" }),
    ];
    for (const piece of pieces) {
      const out = html(piece);
      expect(out).toMatch(/min-w-\[min\([\d.]+rem,100%\)\]/);
      expect(out).toContain("flex-wrap");
    }
  });

  it("los botones y los márgenes de un campo miden lo mismo: el lugar es para lo que se escribe", () => {
    const stepper = html(h(NumberInput, { value: 45, onChange: noop, stepper: "Duración", suffix: "min" }));
    expect(stepper.match(/h-\[48px\] w-\[48px\]/g)).toHaveLength(2);
    expect(stepper).not.toContain("h-12 w-12");
    const search = html(h(SearchInput, { label: "Buscar", value: "press", onChange: noop }));
    expect(search).toContain("pr-[56px] pl-[48px]");
    expect(search).toContain("h-[48px] w-[48px]");
  });
});
