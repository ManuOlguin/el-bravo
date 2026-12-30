import { describe, expect, it } from "vitest";
import { sheetLinkHref } from "./sheet-link";

const ORIGIN = "https://elbravo.test";
const anchor = (href: string, extra: { target?: string; download?: boolean } = {}) => ({
  href,
  target: extra.target ?? "",
  hasAttribute: (name: string) => name === "download" && !!extra.download,
});
const click = (a: ReturnType<typeof anchor> | null, extra: Partial<MouseEvent> = {}) =>
  ({
    button: 0,
    metaKey: false,
    ctrlKey: false,
    shiftKey: false,
    altKey: false,
    defaultPrevented: false,
    target: { closest: () => a },
    ...extra,
  }) as unknown as MouseEvent;

describe("sheetLinkHref", () => {
  it("devuelve el camino de un link interno, con búsqueda y ancla", () => {
    expect(sheetLinkHref(click(anchor(`${ORIGIN}/workout/new?routine=1#notas`)), ORIGIN)).toBe("/workout/new?routine=1#notas");
  });

  it("deja pasar lo que no es un link de la app", () => {
    expect(sheetLinkHref(click(null), ORIGIN)).toBeNull();
    expect(sheetLinkHref(click(anchor("https://wa.me/?text=hola")), ORIGIN)).toBeNull();
    expect(sheetLinkHref(click(anchor(`${ORIGIN}/x`, { target: "_blank" })), ORIGIN)).toBeNull();
    expect(sheetLinkHref(click(anchor(`${ORIGIN}/x.pdf`, { download: true })), ORIGIN)).toBeNull();
  });

  it("deja pasar el toque con otra tecla, con otro botón o ya frenado", () => {
    const a = anchor(`${ORIGIN}/home`);
    expect(sheetLinkHref(click(a, { metaKey: true }), ORIGIN)).toBeNull();
    expect(sheetLinkHref(click(a, { ctrlKey: true }), ORIGIN)).toBeNull();
    expect(sheetLinkHref(click(a, { button: 1 }), ORIGIN)).toBeNull();
    expect(sheetLinkHref(click(a, { defaultPrevented: true }), ORIGIN)).toBeNull();
  });
});
