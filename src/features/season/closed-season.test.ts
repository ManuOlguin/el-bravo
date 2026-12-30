import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({}), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));
vi.mock("@/src/server/actions/seasons", () => ({}));

import { ClosedSeason } from "./ClosedSeason";

const base = { groupId: "g", seasonId: "s", isOwner: false, ownerName: "Ana", endPassed: true };

describe("ClosedSeason", () => {
  it("terminada y sin cerrar, a un admin que no es dueño: quién puede y volver al grupo", () => {
    const out = html(h(ClosedSeason, { ...base, status: "ended" }));
    expect(out).toContain("La temporada terminó");
    expect(out).toContain("Solo Ana puede cambiarla.");
    expect(out).toContain('href="/group/g"');
    for (const gone of ["Ver resultados", "Reabrir", "Borrar"]) expect(out).not.toContain(gone);
    expect(html(h(ClosedSeason, { ...base, ownerName: null, status: "ended" }))).toContain("Solo el dueño puede cambiarla.");
  });
  it("cerrada, como siempre", () => {
    const out = html(h(ClosedSeason, { ...base, status: "finalized" }));
    expect(out).toContain("La temporada está cerrada");
    expect(out).toContain("Solo Ana puede reabrirla.");
    expect(out).toContain("Ver resultados");
  });
});
