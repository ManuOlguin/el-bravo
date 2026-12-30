import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const router = { back: vi.fn(), replace: vi.fn(), push: vi.fn(), refresh: vi.fn() };
const nav = { dirty: false, asked: vi.fn(), closed: vi.fn() };
/** Lo que recibió el `Link` de la flecha: sin DOM, el toque se hace a mano. */
let link: { onClick(e: object): void } | undefined;

vi.mock("next/navigation", () => ({ useRouter: () => router, usePathname: () => "/routines/import" }));
vi.mock("next/link", () => ({
  default: (props: { onClick(e: object): void }) => {
    link = props;
    return null;
  },
}));
vi.mock("./history", () => ({
  createNavHistory: () => ({
    canGoBack: () => true,
    askToLeave: () => {
      if (nav.dirty) nav.asked();
      return nav.dirty;
    },
    closeSheetThen: (go: () => void) => {
      nav.closed();
      go();
    },
  }),
}));

const { PageHeader } = await import("@/src/components/ui/PageHeader");
const { useSheetLinks } = await import("./back");

beforeEach(() => {
  vi.clearAllMocks();
  nav.dirty = false;
  vi.stubGlobal("window", { location: { origin: "http://app.test" } });
});

describe("la flecha", () => {
  const tapArrow = (onBack?: () => void) => {
    renderToStaticMarkup(h(PageHeader, { title: "Importar", parent: "/routines", onBack }));
    link!.onClick({ preventDefault: () => {} });
  };

  it("sin cambios hace lo suyo: `onBack`, o volver", () => {
    const onBack = vi.fn();
    tapArrow(onBack);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(router.back).not.toHaveBeenCalled();
    tapArrow();
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it("con cambios sin guardar pregunta, también si la pantalla puso `onBack`", () => {
    nav.dirty = true;
    const onBack = vi.fn();
    tapArrow(onBack);
    expect(nav.asked).toHaveBeenCalledTimes(1);
    expect(onBack).not.toHaveBeenCalled();
    tapArrow();
    expect(nav.asked).toHaveBeenCalledTimes(2);
    expect(router.back).not.toHaveBeenCalled();
  });
});

describe("un link de adentro de una hoja", () => {
  function tapLink() {
    let onClick!: ReturnType<typeof useSheetLinks>;
    const Probe = () => {
      onClick = useSheetLinks();
      return null;
    };
    renderToStaticMarkup(h(Probe));
    const a = { href: "http://app.test/help", target: "", hasAttribute: () => false };
    const preventDefault = vi.fn();
    onClick({ nativeEvent: { button: 0, defaultPrevented: false, target: { closest: () => a } }, preventDefault } as unknown as React.MouseEvent);
    return preventDefault;
  }

  it("con cambios sin guardar pregunta en lugar de salir", () => {
    nav.dirty = true;
    expect(tapLink()).toHaveBeenCalledTimes(1);
    expect(nav.asked).toHaveBeenCalledTimes(1);
    expect(nav.closed).not.toHaveBeenCalled();
  });

  it("sin cambios no pregunta", () => {
    tapLink();
    expect(nav.asked).not.toHaveBeenCalled();
  });
});
