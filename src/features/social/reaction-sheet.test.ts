import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { REACTION_CATALOG } from "@/src/server/social/reaction-catalog";
import type { ReactionSummary } from "@/src/server/social/reaction-types";
import { ReactionSheet, type ReactionSheetView } from "./ReactionSheet";

const viewer = { id: "me", name: "Fede" };
const nacho = { id: "n", name: "Nacho Pérez" };
const summary: ReactionSummary = [
  { emoji: "🔥", count: 2, mine: true, users: [nacho, viewer] },
  { emoji: "🐐", count: 1, mine: false, users: [nacho] },
];
const noop = () => undefined;
const render = (view: ReactionSheetView | null, s: ReactionSummary = summary) => html(h(ReactionSheet, { view, onView: noop, onClose: noop, summary: s, viewer, onToggle: noop }));
const said = (out: string) => out.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
const tags = (out: string, name: string) => out.match(new RegExp(`<${name} [^>]*>`, "g")) ?? [];
const labels = (list: string[]) => list.map((t) => t.match(/aria-label="([^"]*)"/)?.[1]);

describe("ReactionSheet", () => {
  it("cerrada no arma nada adentro", () => {
    const out = render(null);
    expect(out).not.toContain("game-rx-cell");
    expect(out).not.toContain('role="tab"');
  });

  it("elegir: 'De siempre', las seis categorías y la primera abierta; la tuya, apretada", () => {
    const out = render({ kind: "pick" });
    expect(out).toContain(">Reaccionar</h2>");
    const groups = labels(tags(out, "div").filter((t) => t.includes('role="group"')));
    // Sin almacenamiento (acá no hay `window`) no hay "Recientes".
    expect(groups).toEqual(["De siempre", "Caras"]);
    expect(tags(out, "button").filter((t) => t.includes('role="tab"'))).toHaveLength(6);
    expect(said(out)).toContain("Festejo y premios");
    const cells = tags(out, "button").filter((t) => t.includes("game-rx-cell"));
    expect(cells).toHaveLength(5 + 24);
    expect(labels(cells.filter((t) => t.includes('aria-pressed="true"')))).toEqual(["Reaccionar con 🔥"]);
    expect(said(out)).toContain("Ver quién reaccionó");
  });

  it("sin reacciones todavía, no ofrece ver quién", () => {
    expect(said(render({ kind: "pick" }, []))).not.toContain("Ver quién reaccionó");
  });

  it("en el tope: el aviso y solo las doce que ya están", () => {
    const full: ReactionSummary = REACTION_CATALOG.slice(0, 12).map((emoji) => ({ emoji, count: 1, mine: false, users: [nacho] }));
    const out = render({ kind: "pick" }, full);
    expect(said(out)).toContain("Ya hay 12 reacciones distintas. Sumate a una de estas.");
    expect(tags(out, "button").filter((t) => t.includes("game-rx-cell"))).toHaveLength(12);
    expect(out).not.toContain('role="tab"');
  });

  it("quién reaccionó: filtros que cuentan personas, vos primero y un link por persona", () => {
    const out = render({ kind: "who", emoji: null });
    expect(out).toContain(">Reacciones</h2>");
    const chips = tags(out, "button").filter((t) => t.includes("game-rx-chip"));
    expect(labels(chips)).toEqual(["Todas, 2", "🔥, 2", "🐐, 1"]);
    expect(labels(chips.filter((t) => t.includes('aria-pressed="true"')))).toEqual(["Todas, 2"]);
    expect(tags(out, "a").map((t) => t.match(/href="([^"]*)"/)?.[1])).toEqual(["/profile", "/u/n"]);
    expect(said(out)).toContain("Vos");
    expect(said(out)).toContain("Nacho Pérez");
  });

  it("filtrada por un emoji: solo quienes lo pusieron; si ese emoji ya no está, vuelve a 'Todas'", () => {
    const goat = render({ kind: "who", emoji: "🐐" });
    expect(tags(goat, "a").map((t) => t.match(/href="([^"]*)"/)?.[1])).toEqual(["/u/n"]);
    const gone = render({ kind: "who", emoji: "🧉" });
    expect(tags(gone, "a")).toHaveLength(2);
    expect(labels(tags(gone, "button").filter((t) => t.includes('aria-pressed="true"')))).toEqual(["Todas, 2"]);
  });
});
