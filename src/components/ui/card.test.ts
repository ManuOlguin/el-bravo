import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Card, CardHeader } from "./Card";
import { ListRow } from "./ListRow";
import { Section } from "./Section";

describe("Card", () => {
  it("sin tono es gris, sin borde, y una pantalla vieja puede cambiarle el fondo y el relleno", () => {
    const out = html(h(Card, { className: "bg-surface-2 p-0" }, "x"));
    expect(out).toContain("bg-surface-2");
    expect(out).not.toMatch(/bg-surface-1|p-4|border/);
  });

  it("el tono pinta el módulo", () => {
    expect(html(h(Card, { tone: "blue" }, "x"))).toContain("tone-blue");
  });

  it("título y dato a la derecha", () => {
    const out = html(h(Card, { as: "section", title: "Tu semana", right: "2 de 3" }));
    expect(out).toMatch(/^<section/);
    expect(out).toMatch(/<h2[^>]*>Tu semana<\/h2>/);
    expect(out).toContain("2 de 3");
  });

  it("con href se toca entera; como li, el link va adentro", () => {
    expect(html(h(Card, { href: "/stats", label: "Tus stats" }, "x"))).toMatch(/^<a [^>]*aria-label="Tus stats"/);
    expect(html(h(Card, { as: "li", href: "/stats" }, "x"))).toMatch(/^<li><a /);
  });

  it("con href, el display que pide la pantalla gana; si no pide ninguno, es un bloque", () => {
    const classesOf = (out: string) => out.match(/class="([^"]*)"/)![1].split(" ");
    const flex = classesOf(html(h(Card, { href: "/x", className: "flex items-center gap-3" }, "x")));
    expect(flex).toContain("flex");
    expect(flex).not.toContain("block");
    expect(classesOf(html(h(Card, { href: "/x" }, "x")))).toContain("block");
  });

  it("CardHeader sigue siendo h3: lo buscan los e2e", () => {
    expect(html(h(CardHeader, { title: "Press de Banca" }))).toMatch(/<h3[^>]*>Press de Banca<\/h3>/);
  });
});

describe("Section", () => {
  it("nombra la región y pone el título en h2", () => {
    const out = html(h(Section, { title: "Tus rutinas", children: "x" }));
    expect(out).toMatch(/^<section aria-label="Tus rutinas"/);
    expect(out).toMatch(/<h2[^>]*>Tus rutinas<\/h2>/);
  });
});

describe("ListRow", () => {
  it("con href es un link con flecha", () => {
    const out = html(h(ListRow, { title: "Notificaciones", detail: "Qué te llega", href: "/settings/notifications" }));
    expect(out).toMatch(/^<li><a [^>]*href="\/settings\/notifications"/);
    expect(out).toContain("<svg");
  });

  it("con onClick es un botón; sin nada, texto", () => {
    expect(html(h(ListRow, { title: "Salir", onClick: () => {} }))).toMatch(/^<li><button type="button"/);
    expect(html(h(ListRow, { title: "Versión", trailing: "2.0", as: "div" }))).toMatch(/^<div><div/);
  });

  it("lo de la derecha reemplaza a la flecha", () => {
    expect(html(h(ListRow, { title: "Ana", href: "/u/1", trailing: "3" }))).not.toContain("<svg");
  });
});
