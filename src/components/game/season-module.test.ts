import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SeasonModule } from "./index";

describe("SeasonModule", () => {
  const live = { state: "live", group: "Los Bravos", season: "Verano 27", timeLeft: "Quedan 14 días", href: "/group/g1" } as const;
  const action = h("button", null, "Sumarme a la temporada");
  const nested = (out: string) => /<a [^>]*>(?:(?!<\/a>)[\s\S])*<(?:a|button)[ >]/.test(out);

  it("compitiendo: todo el módulo es un link", () => {
    const out = html(h(SeasonModule, { ...live, standing: { rank: 3, points: 380 }, phrase: "Estás a 110 de Nacho." }));
    expect(out).toMatch(/^<a /);
    expect(out).toContain("380");
  });
  it("con duelo, la frase no se repite; sin duelo, va la frase", () => {
    const props = { ...live, standing: { rank: 3, points: 380 }, phrase: "Estás a 110 de Nacho." };
    const nacho = { who: { id: "u-n", name: "Nacho", initials: "NP" }, points: 490 };
    const duel = html(h(SeasonModule, { ...props, rivals: [nacho] }));
    expect(duel).toContain(" te lleva");
    expect(duel).not.toContain("Estás a 110");
    expect(html(h(SeasonModule, { ...props, rivals: [] }))).toContain("Estás a 110 de Nacho.");
    expect(html(h(SeasonModule, { ...props, standing: { rank: null, points: 380 }, rivals: [nacho] }))).toContain("Estás a 110 de Nacho.");
    expect(html(h(SeasonModule, { ...props, compact: true, rivals: [nacho] }))).toContain("Estás a 110 de Nacho.");
  });
  it("compitiendo: tus puntos van en su ficha, con la palabra", () => {
    const out = html(h(SeasonModule, { ...live, standing: { rank: 3, points: 353 } }));
    const box = out.match(/<p class="game-points-box[^"]*">([\s\S]*?)<\/p>/)?.[1] ?? "";
    expect(box).toContain("Tus puntos: </span>353");
    expect(box).toMatch(/aria-hidden="true"[^>]*>puntos</);
    // Con el puesto tapado, la ficha aclara que son los tuyos.
    const hidden = html(h(SeasonModule, { ...live, standing: { rank: null, points: 353 } }));
    expect(hidden.match(/<p class="game-points-box[^"]*">([\s\S]*?)<\/p>/)?.[1]).toContain(">puntos tuyos<");
    // La fila de una segunda temporada no lleva ficha: no entra sin achicar el nombre del grupo.
    expect(html(h(SeasonModule, { ...live, standing: { rank: 3, points: 353 }, compact: true }))).not.toContain("game-points-box");
  });
  it("sin competir: dice por qué y abre el grupo, sin puntos ni botón", () => {
    const out = html(h(SeasonModule, { ...live, standing: null, outside: "disqualified" }));
    expect(out).toContain("No competís en esta temporada");
    expect(out).toContain('href="/group/g1"');
    expect(out).not.toContain("Tus puntos");
    expect(out).not.toContain("<button");
    expect(html(h(SeasonModule, { ...live, standing: null }))).toContain("Todavía no competís");
  });
  it("por empezar: fecha, cuánto falta y botón", () => {
    const upcoming = { state: "upcoming", season: "Otoño 27", dates: "11 ene al 28 mar", startsIn: "Empieza en 15 días", startDate: "11 ene", href: "/group/g1" } as const;
    const out = html(h(SeasonModule, { ...upcoming, joined: false, action }));
    expect(out).toContain("Empieza en 15 días");
    expect(out).toContain("Sumarme a la temporada");
    expect(nested(out)).toBe(false);
    expect(html(h(SeasonModule, { ...upcoming, joined: true }))).toContain("Arranca el 11 ene. Ya estás adentro.");
  });
});
