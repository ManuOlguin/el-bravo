import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Who } from "@/src/components/ui";
import { Duel, Track, type DuelProps } from "./index";

const person = (id: string, name: string, initials: string): Who => ({ id, name, initials, photoUrl: null });
const maca = person("u-m", "Maca", "MS");
const nacho = person("u-n", "Nacho", "NP");
const flor = person("u-f", "Flor", "FG");
const gone = person("u-g", "Cuenta eliminada", "");
const at = (who: Who, points: number) => ({ who, points });
const render = (props: DuelProps) => html(h(Duel, props));
/** Lo que oye un lector: sin lo que va con `aria-hidden`. Un punto por párrafo. */
const heard = (out: string) => {
  let hidden = 0;
  let text = "";
  for (const [token] of out.replace(/<svg[\s\S]*?<\/svg>|<img[^>]*>/g, "").matchAll(/<[^>]*>|[^<]+/g)) {
    if (!token.startsWith("<")) text += hidden ? "" : token;
    else if (!token.startsWith("</")) hidden += hidden || token.includes('aria-hidden="true"') ? 1 : 0;
    else if (hidden) hidden -= 1;
    else if (token === "</p>") text += "|";
  }
  return text.split("|").filter(Boolean);
};

describe("Duel", () => {
  it("se oye lo mismo que se ve, sin caras ni adornos", () => {
    expect(heard(render({ me: 380, rivals: [at(maca, 352), at(nacho, 490)] }))).toEqual(["Nacho te lleva", "110 puntos", "Maca te sigue a 28"]);
    expect(heard(render({ me: 10, rivals: [at(nacho, 11)] }))).toEqual(["Nacho te lleva", "1 punto"]);
    expect(heard(render({ me: 120, rivals: [at(nacho, 120)] }))).toEqual(["Empatados en 120"]);
  });
  it("quien va adelante, a la derecha", () => {
    const order = (out: string) => [...out.matchAll(/>(Vos|NP)</g)].map((m) => m[1]);
    expect(order(render({ me: 380, rivals: [at(nacho, 490)] }))).toEqual(["Vos", "NP"]);
    expect(order(render({ me: 500, rivals: [at(nacho, 490)] }))).toEqual(["NP", "Vos"]);
  });
  it("sin rivales no rinde nada", () => expect(render({ me: 380, rivals: [] })).toBe(""));
  it("Al de arriba: al HTML solo llega la diferencia con quien tenés adelante", () => {
    const out = render({ me: 380, before: 350, hideNumbers: true, rivals: [at(nacho, 1490), at(flor, 1512), at(maca, 372)] });
    // Puntos ajenos y diferencias con Flor y Maca, de antes y de ahora.
    expect(out).not.toMatch(/1490|1512|372|1132|1162|1107|Flor|Maca/);
    expect(out).not.toMatch(/\b(8|22|33)\b(?!px)/);
    expect(heard(out)).toEqual(["Nacho te lleva", "1110 puntos"]);
  });
  it("Al de arriba, yendo primero: tu cara y nada más", () => {
    const out = render({ me: 380, hideNumbers: true, rivals: [at(nacho, 370)] });
    expect(heard(out)).toEqual(["Vas primero."]);
    expect(out).not.toMatch(/Nacho|NP|370|=</);
  });
  it("una cuenta eliminada lleva una ficha neutra, nunca un hueco", () => {
    for (const out of [render({ me: 1, rivals: [at(gone, 5)] }), render({ me: 5, rivals: [at(gone, 5)] }), render({ me: 5, rivals: [at(gone, 1)] })]) expect(out).toContain("game-duel-nobody");
    expect(render({ me: 1, rivals: [at(gone, 5)] })).toContain("Cuenta eliminada");
    expect(render({ me: 1, rivals: [at(nacho, 5)] })).not.toContain("game-duel-nobody");
  });
  it("en el festejo cuenta, y el lector oye solo la diferencia final", () => {
    const out = render({ me: 438, before: 380, rivals: [at(nacho, 490)] });
    expect(out).toContain("--from:110");
    expect(out).toContain("--to:52");
    expect(heard(out)).toEqual(["Nacho te lleva", "52 puntos"]);
    expect(render({ me: 438, before: 438, rivals: [at(nacho, 490)] })).not.toContain("--from");
  });
  it("`Track` es el nombre viejo de la misma pieza", () => expect(Track).toBe(Duel));
});
