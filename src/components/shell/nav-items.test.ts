import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NAV_ITEMS, ROUTES, hasBar, isRoot, isShellHidden, sectionFor } from "./nav-items";

/** Todas las carpetas con `page.tsx`, escritas como en `app/`: "/group/[id]/settings". */
function appRoutes(dir = path.resolve("app"), base = ""): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name === "page.tsx") return [base || "/"];
    if (!e.isDirectory() || (!base && ["api", "dev"].includes(e.name))) return [];
    return appRoutes(path.join(dir, e.name), `${base}/${e.name}`);
  });
}

describe("ROUTES", () => {
  it("toda página nueva declara su pestaña y si lleva barra", () => {
    const routes = appRoutes().filter((r) => r !== "/" && !isShellHidden(r));
    expect(routes.length).toBeGreaterThan(25);
    expect(routes.filter((r) => !ROUTES[r])).toEqual([]);
  });
});

describe("sectionFor", () => {
  it.each([
    ["/home", "home"],
    ["/groups/new", "groups"],
    ["/group/x1/season/x2/edit", "groups"],
    ["/stats", "stats"],
    ["/profile", "profile"],
    ["/settings/password", "profile"],
    ["/admin/ejercicios", "profile"],
    ["/routines/x1/edit", "home"],
    ["/workout/new", "home"],
    ["/u/x1/followers", "home"],
    ["/notifications", "home"],
  ])("%s, entrando directo, es de %s", (pathname, section) => {
    expect(sectionFor(pathname, null)).toBe(section);
  });

  it("lo que se abre desde varios lados queda en la pestaña de donde venís", () => {
    expect(sectionFor("/u/x1", "groups")).toBe("groups");
    expect(sectionFor("/workout/x1", "profile")).toBe("profile");
  });

  it("lo que tiene pestaña propia no la hereda", () => {
    expect(sectionFor("/group/x1", "home")).toBe("groups");
    expect(sectionFor("/stats", "home")).toBe("stats");
  });

  it("Ajustes y lo que cuelga de él se abren desde las cuatro pestañas: queda la de donde venís", () => {
    expect(sectionFor("/settings", "home")).toBe("home");
    expect(sectionFor("/settings/notifications", "stats")).toBe("stats");
    expect(sectionFor("/help/how", "groups")).toBe("groups");
    expect(sectionFor("/licenses", "profile")).toBe("profile");
    // Entrando directo (un link, una notificación) son de Perfil.
    expect(sectionFor("/settings", null)).toBe("profile");
    expect(sectionFor("/admin/reports", null)).toBe("profile");
  });

  it("ignora una pestaña que no existe y una ruta desconocida", () => {
    expect(sectionFor("/u/x1", "log")).toBe("home");
    expect(sectionFor("/nada", "home")).toBeNull();
    expect(sectionFor(null, "home")).toBeNull();
  });
});

describe("hasBar", () => {
  it.each([
    "/workout/new",
    "/workout/live",
    "/workout/x1/edit",
    "/routines/new",
    "/routines/import",
    "/routines/x1/edit",
    "/routines/x1/live",
    "/groups/new",
    "/group/x1/settings",
    "/group/x1/season/new",
    "/group/x1/season/x2/edit",
    "/group/x1/season/x2/delivery",
    "/group/x1/season/x2/pdf",
    "/settings/profile",
    "/settings/password",
    "/settings/delete-account",
    "/help/report",
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password",
    "/groups/join",
  ])("%s es una tarea: sin barra", (pathname) => {
    expect(hasBar(pathname)).toBe(false);
  });

  it.each(["/home", "/groups", "/stats", "/profile", "/group/x1", "/routines", "/routines/people", "/routines/x1", "/workout/x1", "/u/x1", "/notifications", "/settings", "/settings/notifications", "/help", "/licenses", "/group/x1/season/x2"])(
    "%s se lee: con barra",
    (pathname) => {
      expect(hasBar(pathname)).toBe(true);
    }
  );

  it("una dirección que no existe tiene cómo salir", () => {
    expect(hasBar("/nada")).toBe(true);
  });
});

describe("la barra", () => {
  it("es Inicio, Grupos, Entrenar, Stats y Perfil", () => expect(NAV_ITEMS.map((i) => i.label)).toEqual(["Inicio", "Grupos", "Entrenar", "Stats", "Perfil"]));
  it("Entrenar es una acción, no un lugar: en computadora su link lleva a las rutinas", () =>
    expect(NAV_ITEMS.find((i) => i.primary)).toMatchObject({ id: "train", href: "/routines", icon: "play" }));
});

describe("raíces", () => {
  it("las raíces son las cuatro pestañas, no Entrenar", () => {
    expect(["/home", "/groups", "/stats", "/profile"].every(isRoot)).toBe(true);
    expect(isRoot("/workout/new")).toBe(false);
    expect(isRoot("/groups/new")).toBe(false);
  });

  it("ninguna ruta pide campana: solo la llevan las raíces, en `TopBar`", () => {
    expect(Object.values(ROUTES).some((r) => "bell" in r)).toBe(false);
  });
});
