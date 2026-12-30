import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Who } from "@/src/components/ui";
import { ProfileHead, type ProfileHeadProps } from "./ProfileHead";

const flor: Who = { id: "u-flor", name: "Flor Méndez", initials: "FM", photoUrl: null };
const me: Who = { id: "u-me", name: "Fede Paz", initials: "FP", photoUrl: null, you: true };
type Stats = NonNullable<ProfileHeadProps["stats"]>;
// 18 semanas en la cuenta, 17 cumplidas.
const goalProgress = Array.from({ length: 18 }, (_, i) => ({ weekKey: `2026-W${String(i + 1).padStart(2, "0")}`, goal: 3, done: 3, extra: 0, current: i === 17 })) as Stats["goalProgress"];
const stats: Stats = { currentStreakWeeks: 17, perfectWeeks: 17, totals: { workouts: 1214, minutes: 13260 }, goalProgress };
const base: ProfileHeadProps = {
  who: flor,
  userId: "u-flor",
  bio: "Corro los martes",
  since: "En El Bravo desde agosto de 2026",
  relation: "Se siguen",
  mutual: "Sofi, Tomi y 4 más",
  counts: { followers: 7, following: 1, workouts: 1214 },
  stats,
  nameAs: "p",
  children: h("button", null, "Siguiendo"),
};
/** Lo que se lee, sin etiquetas ni dibujos, con los espacios de corrido. */
const said = (out: string) => out.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]*>/g, " ").replace(/[\s\u00a0]+/g, " ");
const links = (out: string) => [...out.matchAll(/<a [^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => [m[1], said(m[2]).trim()]);

describe("ProfileHead", () => {
  it("perfil ajeno: contadores que abren las listas, la relación, en común y las cuatro fichas", () => {
    const out = html(h(ProfileHead, base));
    expect(links(out)).toEqual([
      ["/u/u-flor/followers", "7 seguidores"],
      ["/u/u-flor/following", "1 seguido"],
    ]);
    const text = said(out);
    expect(text).toContain("En El Bravo desde agosto de 2026 · Se siguen");
    expect(text).toContain("Seguidores en común: Sofi, Tomi y 4 más");
    for (const tile of ["Entrenos 1.214", "Tiempo entrenado 221 h", "Racha actual 17 semanas", "Semanas cumplidas 17 de 18"]) expect(text).toContain(tile);
    expect(out.match(/<dt/g)).toHaveLength(4);
    expect(out).toContain('aria-label="Quién es"');
    expect(out).not.toContain("<h1");
  });

  it("los contadores no llevan caras: dos links con su número y nada más", () => {
    const nav = html(h(ProfileHead, base)).match(/<nav[\s\S]*?<\/nav>/)?.[0] ?? "";
    expect(nav).toContain('aria-label="Seguidores y seguidos"');
    expect(nav.match(/<a /g)).toHaveLength(2);
    expect(nav).not.toMatch(/<img|<svg/);
    // El "·" entre los dos es dibujo: no se lee.
    expect(nav).toMatch(/<span aria-hidden="true"[^>]*>·<\/span>/);
  });

  it("tu perfil: tu nombre es el título, sin relación ni en común", () => {
    const out = html(h(ProfileHead, { ...base, who: me, userId: "u-me", since: "Desde agosto de 2026", relation: null, mutual: null, nameAs: undefined, children: h("a", { href: "/settings/profile" }, "Editar perfil") }));
    expect(out).toMatch(/<h1[^>]*>Fede Paz<\/h1>/);
    expect(out).toContain('aria-label="Quién sos"');
    const text = said(out);
    expect(text).not.toContain("Seguidores en común");
    expect(text).not.toContain("Ajustes");
    expect(text).toContain("Racha actual 17 semanas");
  });

  it("sin entrenamientos no hay fichas; con una sola semana se dice en singular", () => {
    const empty = html(h(ProfileHead, { ...base, counts: { followers: 0, following: 0, workouts: 0 } }));
    expect(empty).not.toContain("<dl");
    expect(said(empty)).toContain("0 seguidores");
    const one = html(h(ProfileHead, { ...base, stats: { ...stats, currentStreakWeeks: 1 } }));
    expect(said(one)).toContain("Racha actual 1 semana ");
  });

  it("semanas cumplidas: la que está en curso no entra hasta que se cumple", () => {
    const tile = (perfectWeeks: number, weeks: [done: number, skipped?: true][]) => {
      const goalProgress = weeks.map(([done, skipped], i) => ({ ...stats.goalProgress[i], done, current: i === weeks.length - 1, skipped }));
      return said(html(h(ProfileHead, { ...base, stats: { ...stats, perfectWeeks, goalProgress } }))).match(/Semanas cumplidas (.*?) $/)?.[1].trim();
    };
    expect(tile(2, [[3], [3], [0]])).toBe("2 de 2");
    expect(tile(3, [[3], [3], [3]])).toBe("3 de 3");
    expect(tile(2, [[3], [3], [1], [0]])).toBe("2 de 3");
    // Primera semana sin cumplir, en curso o terminada: todavía no hay de cuántas.
    expect(tile(0, [[1]])).toBe("0");
    expect(tile(0, [[1, true], [0]])).toBe("0");
  });

  it("un nombre largo usa la letra de un escalón menos", () => {
    const long = html(h(ProfileHead, { ...base, who: { ...flor, name: "Maximiliano Fernández Etcheverry" } }));
    expect(long).toMatch(/<p class="[^"]*text-ui-md[^"]*"[^>]*>Maximiliano/);
    expect(html(h(ProfileHead, base))).toMatch(/<p class="[^"]*text-ui-lg[^"]*"[^>]*>Flor/);
  });
});
