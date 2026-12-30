import { describe, expect, it } from "vitest";
import { outsideCopy, seasonCopy, upcomingText } from "./season-copy";

describe("seasonCopy", () => {
  it("sin publicar: el botón es solo del admin", () => {
    const base = { state: "unpublished", group: "Los Bravos", season: "Primavera 26" } as const;
    expect(seasonCopy(base)).toEqual({ title: "Primavera 26", text: "Terminó. Faltan los resultados de Los Bravos.", action: null });
    expect(seasonCopy({ ...base, publishHref: "/p" }).action).toEqual({ href: "/p", label: "Publicar los resultados", primary: true });
  });
  it("publicada", () => {
    expect(seasonCopy({ state: "published", season: "Primavera 26", detail: "Ganó Flor.", href: "/r" })).toEqual({
      title: "Primavera 26 ya tiene podio",
      text: "Ganó Flor.",
      action: { href: "/r", label: "Ver la entrega de premios", primary: true },
    });
  });
  it("sin temporada", () => {
    expect(seasonCopy({ state: "none", group: "Los Bravos" })).toEqual({ title: "Los Bravos", text: "Ahora no hay ninguna temporada en juego.", action: null });
    expect(seasonCopy({ state: "none", group: "Los Bravos", createHref: "/c" }).action).toEqual({ href: "/c", label: "Crear una temporada", primary: false });
  });
});

it("por empezar: sumado o no", () => {
  expect(upcomingText({ joined: true, startDate: "11 ene" })).toBe("Arranca el 11 ene. Ya estás adentro.");
  expect(upcomingText({ joined: false, startDate: "11 ene" })).toBe("Sumate ahora y arrancás desde el primer día.");
});

it("en juego, sin competir: el texto dice por qué", () => {
  const s = { season: "Verano 27", group: "Los Bravos" };
  expect(outsideCopy({ ...s, why: "pending" })).toEqual({ title: "Todavía no competís", text: "Vas a entrar a Verano 27 sin hacer nada, con lo que ya entrenaste." });
  expect(outsideCopy({ ...s, why: "disqualified" })).toEqual({ title: "No competís en esta temporada", text: "Anularon tus puntos en Verano 27, con Los Bravos." });
  expect(outsideCopy({ ...s, why: "left" })).toEqual({ title: "Te fuiste de la temporada", text: "Verano 27, con Los Bravos." });
});
