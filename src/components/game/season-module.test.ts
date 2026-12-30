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
  describe("por empezar", () => {
    const upcoming = { state: "upcoming", season: "Otoño 27", days: 12, detail: "11 ene al 28 mar" } as const;
    const words = (out: string) => out.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

    it("la cuenta regresiva se lee de corrido y no dice la fecha de otra forma", () => {
      const out = html(h(SeasonModule, upcoming));
      expect(words(out)).toBe("12 días para Otoño 27 11 ene al 28 mar");
      expect(out).toContain('aria-label="Otoño 27"');
      expect(out).toContain("<svg");
      expect(out).not.toContain("<a ");
    });
    it("con `href` el link es la frase entera; el botón queda afuera de la tarjeta", () => {
      const out = html(h(SeasonModule, { ...upcoming, href: "/group/g1", action }));
      expect(words(out.match(/<a [^>]*href="\/group\/g1"[^>]*>([\s\S]*?)<\/a>/)![1])).toBe("12 días para Otoño 27");
      expect(out).toContain("Sumarme a la temporada");
      expect(nested(out)).toBe(false);
    });
    it("un nombre largo o tres cifras cambian la forma, no el texto", () => {
      expect(html(h(SeasonModule, upcoming))).not.toContain("data-long");
      expect(html(h(SeasonModule, { ...upcoming, season: "Temporada de pretemporada y otoño" }))).toContain("data-long");
      expect(html(h(SeasonModule, { ...upcoming, days: 120 }))).toContain("data-digits=\"3\"");
    });
    it("`small`: debajo de otra temporada va sin muñeco ni número gigante", () => {
      const out = html(h(SeasonModule, { ...upcoming, small: true, action }));
      expect(words(out)).toContain("12 días para Otoño 27");
      expect(out).not.toContain("<svg");
      expect(out).not.toContain("game-countdown-number");
      expect(out).toContain("Sumarme a la temporada");
    });
  });
});
