import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Icon, iconNames } from "./Icon";

describe("Icon", () => {
  it.each(iconNames)("%s dibuja algo y es decorativo", (name) => {
    const out = html(h(Icon, { name }));
    expect(out).toMatch(/<path d="M|<circle/);
    expect(out).toContain('aria-hidden="true"');
  });

  it("el engranaje existe y no es el dibujo de los deslizadores", () => {
    expect(iconNames).toContain("gear");
    expect(html(h(Icon, { name: "gear" }))).not.toBe(html(h(Icon, { name: "settings" })));
  });

  it("hereda el color y respeta el tamaño", () => {
    const out = html(h(Icon, { name: "check", size: 18 }));
    expect(out).toContain('width="18"');
    expect(out).toContain('stroke="currentColor"');
    expect(out).toContain('fill="none"');
  });

  it("los de actividad usan la caja de 48 y la bola se puede pintar aparte", () => {
    const out = html(h(Icon, { name: "sport-running" }));
    expect(out).toContain('viewBox="0 0 48 48"');
    expect(out).toContain('fill="var(--icon-ball, currentColor)"');
  });

  it("están los tres del entrenamiento en curso: seguir, pausar y terminar", () => {
    expect(iconNames).toEqual(expect.arrayContaining(["play", "pause", "stop"]));
  });

  it("está la manija de arrastrar", () => {
    expect(iconNames).toContain("grip");
  });

  it("`filled` lo rellena (pestaña activa)", () => {
    expect(html(h(Icon, { name: "home", filled: true }))).toContain('fill="currentColor"');
  });
});
