import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EmptyState } from "./EmptyState";
import { InlineNotice } from "./InlineNotice";

describe("EmptyState", () => {
  it("con pose dibuja la figura sobre el color del módulo", () => {
    const out = html(h(EmptyState, { tone: "pink", pose: "wave", title: "Todavía no seguís a nadie" }));
    expect(out).toContain("tone-pink");
    expect(out).toContain("var(--figure-front)");
  });

  it("la forma vieja, con un ícono suelto, sigue andando y es gris", () => {
    const out = html(h(EmptyState, { icon: "!", title: "Algo salió mal", description: "Probá de nuevo", action: "botón" }));
    expect(out).toContain("tone-gray");
    expect(out).toContain("Probá de nuevo");
    expect(out).toContain("botón");
  });

  it("puede ser el h1 de la pantalla", () => {
    expect(html(h(EmptyState, { title: "No encontramos esta página", as: "h1" }))).toMatch(/<h1[^>]*>No encontramos/);
  });
});

describe("InlineNotice", () => {
  it("un error interrumpe al lector de pantalla; el resto no", () => {
    expect(html(h(InlineNotice, { kind: "danger", children: "No se guardó" }))).toContain('role="alert"');
    expect(html(h(InlineNotice, { children: "Recuperamos lo que habías cargado" }))).toContain('role="status"');
  });
  it("lleva ícono y lugar para una acción", () => {
    const out = html(h(InlineNotice, { kind: "danger", action: "Reintentar", children: "No se guardó" }));
    expect(out).toContain("<svg");
    expect(out).toContain("Reintentar");
  });
});
