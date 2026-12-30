import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConfirmDanger, typedMatches } from "./ConfirmDanger";

const noop = () => {};

describe("ConfirmDanger", () => {
  const base = { open: true, onClose: noop, onConfirm: noop, title: "¿Borrar la rutina?", confirmLabel: "Borrar" };

  it("la palabra vale sin importar mayúsculas ni espacios", () => {
    expect(typedMatches(" borrar ", "BORRAR")).toBe(true);
    expect(typedMatches("borra", "BORRAR")).toBe(false);
    expect(typedMatches("", undefined)).toBe(true);
  });

  it("primero el que borra y al pie el seguro, grande", () => {
    const out = html(h(ConfirmDanger, base));
    expect(out.indexOf("key-danger")).toBeLessThan(out.indexOf("key-primary"));
    expect(out).toContain("Cancelar");
  });

  it("si pide una palabra, arranca deshabilitado", () => {
    const out = html(h(ConfirmDanger, { ...base, typeToConfirm: "BORRAR" }));
    expect(out).toContain("Para confirmar, escribí BORRAR");
    expect(out).toMatch(/<button[^>]*key-danger[^>]*disabled=""|<button[^>]*disabled=""[^>]*key-danger/);
  });

  it("cerrada no deja nada montado: la palabra no queda escrita", () => {
    expect(html(h(ConfirmDanger, { ...base, open: false }))).not.toContain("key-danger");
  });
});
