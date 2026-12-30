import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const at = vi.hoisted(() => ({ path: "/home" }));
vi.mock("next/navigation", () => ({ usePathname: () => at.path }));
vi.mock("./useSection", () => ({ useSection: () => "home" }));
vi.mock("./unread", () => ({ useUnread: () => 0 }));

import { TopBar } from "./TopBar";

/** Las etiquetas `<a …>` de la cabecera, enteras. */
const links = (out: string) => out.match(/<a [^>]*>/g) ?? [];

describe("TopBar", () => {
  it.each(["/home", "/groups", "/stats", "/profile"])("en %s: logotipo, campana y engranaje, sin tu cara", (path) => {
    at.path = path;
    const out = html(h(TopBar));
    expect(out).toContain('aria-label="El Bravo, ir a Inicio"');
    expect(out).toContain('aria-label="Notificaciones"');
    const gear = links(out).find((a) => a.includes('aria-label="Ajustes"'));
    expect(gear).toContain('href="/settings"');
    // En Perfil tampoco se esconde.
    expect(gear).not.toMatch(/class="[^"]*\bhidden\b/);
    expect(out).not.toContain("Tu perfil");
    expect(out).not.toContain('href="/profile" aria-label');
  });
});
