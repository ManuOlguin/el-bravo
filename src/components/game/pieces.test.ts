import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { expect, it } from "vitest";
import type { Who } from "@/src/components/ui";
import { ActivityCard, AwardCard, Podium, ReactionCells, ReactionPills, RoutinePoster, ROW_FIT, SeasonModule, StandingRow, WeekRing, type StandingData } from "./index";

const flor: Who = { id: "u-flor", name: "Flor", initials: "FL", photoUrl: null };
const me: Who = { id: "u-me", name: "Fede", initials: "FE", photoUrl: null, you: true };
const row = (who: Who, over: Partial<StandingData> = {}): StandingData => ({ who, hasProfile: true, state: "active", rank: 2, points: 490, weekDays: 2, weeksMet: [true], totalDays: 12, ...over });
const live = { state: "live", group: "Los Bravos", season: "Verano", timeLeft: "Quedan 14 días", href: "/group/g1" } as const;
/** Lo que se ve y lo que se oye, sin clases ni dibujos. */
const said = (out: string) => [out.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]*>/g, " "), ...[...out.matchAll(/(?:aria-label|value)="([^"]*)"/g)].map((m) => m[1])].join(" ");

it("tu fila, si ya no competís, va apagada y no en lima", () => {
  for (const state of ["left", "disqualified"] as const) {
    const out = html(h(StandingRow, { row: row(me, { state, rank: null }), weeklyGoal: 3 }));
    expect(out).not.toContain("data-me");
    expect(out).toContain("data-out");
    expect(out).toContain("Vos");
  }
  expect(html(h(StandingRow, { row: row(me), weeklyGoal: 3 }))).toContain("data-me");
});

it("la tarjeta de actividad dibuja el foco adentro, donde no se recorta", () => {
  const out = html(h(ActivityCard, { who: flor, title: "Running", detail: "52 min", href: "/w/1", reactions: null, photo: { src: "/a.png", onOpen: () => undefined } }));
  expect(out.match(/game-focus-inside/g)).toHaveLength(2);
});

it("cada tarjeta tiene un solo link a la persona, con su nombre", () => {
  for (const [who, name] of [[me, "Vos"], [flor, "Flor"]] as const) {
    const out = html(h(ActivityCard, { who, title: "Running", detail: "52 min", href: "/w/1", reactions: null, profileHref: "/perfil" }));
    const links = [...out.matchAll(/<a [^>]*href="\/perfil"[^>]*>/g)].map((m) => m[0]).filter((a) => !(a.includes('aria-hidden="true"') && a.includes('tabindex="-1"')));
    expect(links).toHaveLength(1);
    expect(links[0]).not.toContain("aria-label");
    expect(out).toContain(`>${name}</a>`);
    expect(out).not.toContain("Tu perfil");
  }
});

it("sin objetivo, el anillo va vacío", () => {
  expect(html(h(WeekRing, { who: flor, days: 0, of: 0 }))).not.toContain("data-done");
  expect(html(h(WeekRing, { who: flor, days: 3, of: 3 }))).toContain("data-done");
});

it("sin rivales no hay duelo", () => {
  const standing = { rank: 1, points: 380 };
  expect(html(h(SeasonModule, { ...live, standing, rivals: [] }))).not.toContain("game-duel");
  expect(html(h(SeasonModule, { ...live, standing, rivals: [{ who: flor, points: 490 }] }))).toContain("game-duel");
});

it("sin competir, la segunda temporada también va compacta", () => {
  const out = html(h(SeasonModule, { ...live, standing: null, compact: true }));
  expect(out).toContain("width:44px");
  expect(out).not.toContain("font-title");
  expect(html(h(SeasonModule, { ...live, standing: null }))).toContain("width:48px");
});

it("podio: vacío no rinde nada; con uno y con dos, los escalones que hay", () => {
  const entry = (who: Who, rank: number) => ({ who, rank, points: 300 });
  const steps = (...entries: ReturnType<typeof entry>[]) => [...html(h(Podium, { weeklyGoal: 3, entries })).matchAll(/data-step="(\d)"/g)].map((m) => m[1]);
  expect(html(h(Podium, { weeklyGoal: 3, entries: [] }))).toBe("");
  expect(steps(entry(flor, 1))).toEqual(["1"]);
  expect(steps(entry(flor, 1), entry(me, 2))).toEqual(["2", "1"]);
});

it("un entrenamiento sin puntos no muestra +0", () => {
  const card = (points: number) => html(h(ActivityCard, { who: flor, title: "Running", detail: "52 min", href: "/w/1", reactions: null, points, pointsLabel: "Verano" }));
  expect(card(0)).not.toMatch(/game-points|Verano/);
  expect(card(25)).toContain("+25");
});

it("puesto y puntos tapados: ninguna cifra llega al HTML", () => {
  const out = html(h(StandingRow, { row: row(flor, { rank: null, points: null, totalDays: null }), weeklyGoal: 3, hideWeek: true }));
  expect(said(out)).not.toMatch(/\d/);
  expect(said(html(h(StandingRow, { row: row(flor), weeklyGoal: 3, hideWeek: true })))).toMatch(/490[\s\S]*Puesto 2/);
});
it("con tu puesto tapado no hay duelo, aunque lleguen rivales", () => {
  const out = html(h(SeasonModule, { ...live, standing: { rank: null, points: 380 }, rivals: [{ who: flor, points: 490 }] }));
  expect(out).not.toContain("game-duel");
  expect(said(out)).not.toMatch(/490|Flor/);
});

it("los puntos del premio se oyen con su unidad", () => {
  const badge = (points: number) => said(html(h(AwardCard, { award: { name: "El más constante", description: "Más días", points } })));
  expect(badge(10)).toMatch(/\+10\s+puntos/);
  expect(badge(1)).toMatch(/\+1\s+punto\s/);
});

it("la medalla de una temporada publicada es un dibujo: no anuncia un puesto", () => {
  const out = html(h(SeasonModule, { state: "published", season: "Primavera", detail: "10 personas", href: "/s/1" }));
  expect(out).toMatch(/aria-hidden="true"[^>]*><span role="img" aria-label="Puesto 1"/);
});

it("un nombre que no entra al lado del dibujo lo hace bajar, y se corta en dos renglones", () => {
  const poster = (name: string) => html(h(RoutinePoster, { routine: { id: "r1", name }, reason: "Te toca", facts: [], startHref: "/r/1/live", href: "/r/1" }));
  expect(poster("Piernas")).not.toContain("data-long");
  expect(poster("Full body rápido")).toContain("data-long");
  expect(poster("Full body rápido")).toContain("line-clamp-2");
});

/** Las etiquetas `<button …>` enteras. */
const buttons = (out: string) => out.match(/<button [^>]*>/g) ?? [];

it("fichas de reacción: la tuya marcada, '+N' con sus dos cuentas, '+' y un camino sin gesto", () => {
  const noop = () => undefined;
  const reactions = ["🔥", "💪", "👏", "😂", "🐐"].map((emoji, i) => ({ emoji, count: 5 - i }));
  const out = html(h(ReactionPills, { reactions, mine: ["💪"], suggested: [], fit: ROW_FIT, onToggle: noop, onPick: noop, onWho: noop }));
  const pills = buttons(out).filter((b) => b.includes('aria-label="Reaccionar con '));
  expect(pills).toHaveLength(4);
  expect(pills.filter((b) => b.includes('aria-pressed="true"'))).toEqual([expect.stringContaining('aria-label="Reaccionar con 💪, 4"')]);
  expect(pills[3]).toContain("data-narrow-hidden");
  // "+1" desde 360 px y "+2" más angosto: el CSS muestra una de las dos.
  expect(out).toMatch(/>\+1<\/b>/);
  expect(out).toMatch(/>\+2<\/b>/);
  expect(buttons(out).some((b) => b.includes('aria-label="Ver las demás reacciones"'))).toBe(true);
  expect(buttons(out).some((b) => b.includes('aria-label="Elegir una reacción"') && b.includes('aria-haspopup="dialog"'))).toBe(true);
  expect(said(out)).toContain("Ver quién reaccionó");
  // El texto con nombres ("Vos, Lucía y 4 más") ya no va.
  expect(said(out)).not.toMatch(/ y \d+ más/);
});

it("sin reacciones: las sugeridas sin número y sin nada para ver quién", () => {
  const noop = () => undefined;
  const out = html(h(ReactionPills, { reactions: [], mine: [], suggested: ["💪", "🔥"], fit: ROW_FIT, onToggle: noop, onPick: noop, onWho: noop }));
  expect(buttons(out).filter((b) => b.includes('aria-label="Reaccionar con '))).toHaveLength(2);
  expect(said(out)).not.toContain("Ver quién reaccionó");
  expect(out).not.toContain("<b>");
});

it("celdas de la grilla: un botón con nombre por emoji, la tuya apretada", () => {
  const out = html(h(ReactionCells, { label: "De siempre", emojis: ["💪", "🔥"], mine: new Set(["🔥"]), onToggle: () => undefined }));
  expect(out).toContain('role="group"');
  expect(out).toContain('aria-label="De siempre"');
  const cells = buttons(out);
  expect(cells).toHaveLength(2);
  expect(cells[1]).toContain('aria-label="Reaccionar con 🔥"');
  expect(cells[1]).toContain('aria-pressed="true"');
  expect(cells[0]).toContain('aria-pressed="false"');
});
