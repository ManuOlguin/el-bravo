import { describe, expect, it } from "vitest";
import { countdownCopy, outsideCopy, seasonCopy } from "./season-copy";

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

it("la cuenta regresiva: plural, singular y el día que empieza", () => {
  expect(countdownCopy("Verano 27", 120)).toEqual({ big: "120", text: "días para Verano 27" });
  expect(countdownCopy("Verano 27", 12)).toEqual({ big: "12", text: "días para Verano 27" });
  expect(countdownCopy("Verano 27", 1)).toEqual({ big: "1", text: "día para Verano 27" });
  expect(countdownCopy("Verano 27", 0)).toEqual({ big: "Hoy", text: "empieza Verano 27" });
  // El reloj del servidor puede ir un paso atrás del estado: nunca un número negativo.
  expect(countdownCopy("Verano 27", -1)).toEqual({ big: "Hoy", text: "empieza Verano 27" });
});

it("en juego, sin competir: el texto dice por qué", () => {
  const s = { season: "Verano 27", group: "Los Bravos" };
  expect(outsideCopy({ ...s, why: "pending" })).toEqual({ title: "Todavía no competís", text: "Vas a entrar a Verano 27 sin hacer nada, con lo que ya entrenaste." });
  expect(outsideCopy({ ...s, why: "disqualified" })).toEqual({ title: "No competís en esta temporada", text: "Anularon tus puntos en Verano 27, con Los Bravos." });
  expect(outsideCopy({ ...s, why: "left" })).toEqual({ title: "Te fuiste de la temporada", text: "Verano 27, con Los Bravos." });
});
