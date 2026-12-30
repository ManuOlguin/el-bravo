import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Avatar } from "./Avatar";
import { Medal } from "./Medal";
import type { Who } from "./who";

const ana: Who = { id: "u1", name: "Ana Paz", initials: "AP" };

describe("Avatar", () => {
  it("sin foto muestra las iniciales sobre un tono fijo por persona", () => {
    const out = html(h(Avatar, { who: ana }));
    expect(out).toContain(">AP<");
    expect(out).toMatch(/face-[1-5]/);
    expect(html(h(Avatar, { who: { ...ana, name: "Otro nombre" } }))).toContain(out.match(/face-[1-5]/)![0]);
  });

  it("el lima es solo de quien mira, con tinta oscura y 'Vos' como nombre", () => {
    const out = html(h(Avatar, { who: { ...ana, you: true } }));
    expect(out).toContain("face-you");
    expect(out).not.toContain("text-fg");
    expect(out).toContain('title="Vos"');
  });

  it("con foto la muestra", () => {
    expect(html(h(Avatar, { who: { ...ana, photoUrl: "https://r2/a.jpg" } }))).toContain('src="https://r2/a.jpg"');
  });

  it("la forma vieja (name, src, href) sigue andando", () => {
    const out = html(h(Avatar, { name: "Leo", href: "/u/2", size: "sm" }));
    expect(out).toMatch(/^<a [^>]*aria-label="Leo"/);
    expect(out).toContain(">L<");
    expect(html(h(Avatar, { name: null }))).toContain('title="Usuario"');
  });
});

describe("Medal", () => {
  it("del 1 al 3 es festoneada y del metal que toca", () => {
    expect(html(h(Medal, { rank: 1 }))).toContain("--color-gold)");
    expect(html(h(Medal, { rank: 2 }))).toContain("--color-silver)");
    expect(html(h(Medal, { rank: 3 }))).toContain("--color-bronze)");
  });

  it("del cuarto en adelante es lisa, y el puesto se lee", () => {
    const out = html(h(Medal, { rank: 4 }));
    expect(out).not.toContain("<svg");
    expect(out).toContain('aria-label="Puesto 4"');
  });

  it("el número se mide con la medalla, no con la letra del teléfono", () => {
    for (const size of [32, 48, 64]) {
      const out = html(h(Medal, { rank: 12, size }));
      expect(out).toContain(`font-size:${size / 2}px`);
      expect(out).not.toContain("text-ui-");
    }
  });

  it("sin puesto es una medalla vacía y decorativa", () => {
    const out = html(h(Medal, { rank: 0 }));
    expect(out).toContain("<svg");
    expect(out).toContain('aria-hidden="true"');
    expect(out).not.toMatch(/Puesto|>0</);
  });
});
