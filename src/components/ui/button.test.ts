import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Button, IconButton, LinkButton, buttonClasses } from "./Button";

describe("Button", () => {
  it.each(["primary", "secondary", "danger"] as const)("%s es una tecla con canto", (variant) => {
    expect(buttonClasses({ variant }).split(" ")).toEqual(expect.arrayContaining(["key", `key-${variant}`]));
  });

  it("plain y ghost son lo mismo, sin canto", () => {
    expect(buttonClasses({ variant: "ghost" })).toBe(buttonClasses({ variant: "plain" }));
    expect(buttonClasses({ variant: "plain" }).split(" ")).not.toContain("key");
  });

  it("todos los tamaños llegan a 44 px con alto mínimo, no fijo", () => {
    expect(buttonClasses({ size: "sm" })).toContain("min-h-11");
    expect(buttonClasses({ size: "md" })).toContain("min-h-12");
    expect(buttonClasses({ size: "lg" })).toContain("min-h-14");
    expect(buttonClasses({ size: "lg" })).not.toMatch(/(^| )h-/);
  });

  it("pendiente: deshabilitado, ocupado y con texto para el lector de pantalla", () => {
    const out = html(h(Button, { pending: true }, "Guardar"));
    expect(out).toContain('aria-busy="true"');
    expect(out).toContain("disabled");
    expect(out).toContain("Cargando…");
    expect(out).toContain("Guardar");
  });

  it("el ícono va antes del texto", () => {
    expect(html(h(Button, { icon: "plus" }, "Crear"))).toMatch(/<svg[\s\S]*<\/svg>Crear/);
  });

  it("LinkButton es un enlace con la misma forma", () => {
    const out = html(h(LinkButton, { href: "/home", variant: "secondary" }, "Ir"));
    expect(out).toMatch(/^<a /);
    expect(out).toContain('href="/home"');
    expect(out).toContain("key-secondary");
  });

  it("IconButton lleva nombre y nunca baja de 44 px, aunque la pantalla pida menos", () => {
    const out = html(h(IconButton, { label: "Cerrar", icon: "close", className: "h-9 w-9" }));
    expect(out).toContain('aria-label="Cerrar"');
    expect(out).toContain("min-h-11 min-w-11");
  });
});
