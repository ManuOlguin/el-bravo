import { createElement as h, type ComponentProps } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/src/lib/nav/back", () => ({ useArrow: () => () => {} }));
vi.mock("next/navigation", () => ({ usePathname: () => "/u/x1" }));
vi.mock("@/src/components/shell/unread", () => ({ useUnread: () => 3 }));

import { PageHeader } from "./PageHeader";

type Props = ComponentProps<typeof PageHeader>;

describe("PageHeader", () => {
  it("una pantalla interna lleva flecha, título y su botón; nunca la campana", () => {
    const out = html(h(PageHeader, { title: "Flor", parent: "/u", action: h("button", null, "Compartir") }));
    expect(out).toContain('aria-label="Volver"');
    expect(out).toContain(">Flor</h1>");
    expect(out).toContain("Compartir");
    // Con tres sin ver y en una pantalla que antes la mostraba.
    expect(out).not.toContain("Notificaciones");
  });
});

/** Lo comprueba `tsc`: si una mezcla vuelve a compilar, `@ts-expect-error` queda sin uso y falla `npm run typecheck`. */
describe("PageHeaderProps", () => {
  it("no deja mezclar las props nuevas con las viejas", () => {
    const valid: Props[] = [
      { title: "Ajustes", detail: "ana", parent: "/profile", action: null, onBack: () => {} },
      { title: "Ajustes", subtitle: "ana", back: "/profile", actions: null, className: "mb-0" },
      { title: "Stats", subtitle: "Tus números" },
    ];
    const mixed: Props[] = [
      // @ts-expect-error `parent` con las props viejas
      { title: "Ajustes", parent: "/profile", subtitle: "ana", actions: null },
      // @ts-expect-error `back` con las props nuevas
      { title: "Ajustes", back: "/profile", detail: "ana", action: null },
      // @ts-expect-error las props nuevas piden `parent`
      { title: "Ajustes", detail: "ana" },
    ];
    expect([valid.length, mixed.length]).toEqual([3, 3]);
  });
});
