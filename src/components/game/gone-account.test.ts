import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { Who } from "@/src/components/ui";
import { ActivityCard, PersonRow, Podium, StandingRow, type StandingData } from "./index";

const flor: Who = { id: "u1", name: "Flor", initials: "FL", photoUrl: null };
/** Lo que devuelve `toWho` para una cuenta eliminada (contrato 5.4). */
const gone: Who = { id: "u6", name: "Cuenta eliminada", initials: "", photoUrl: null };
const row = (who: Who): StandingData => ({ who, hasProfile: who !== gone, state: "active", rank: 2, points: 490, weekDays: 2, weeksMet: [true], totalDays: 12 });

describe("cuenta eliminada", () => {
  it("la fila no lleva cara ni link, y conserva puesto y puntos", () => {
    const out = html(h(StandingRow, { row: row(gone), weeklyGoal: 3, hideWeek: true, href: "/u/u6", onSelect: () => undefined }));
    expect(out).not.toMatch(/game-face|<a |<button/);
    expect(out).toContain("Cuenta eliminada");
    expect(out).toContain("490");
    expect(out).toContain("Puesto 2");
  });
  it("la fila de una persona sí", () => {
    expect(html(h(StandingRow, { row: row(flor), weeklyGoal: 3, href: "/u/u1" }))).toMatch(/<a .*game-face/);
  });
  it("el podio conserva el escalón", () => {
    const out = html(h(Podium, { weeklyGoal: 3, entries: [{ who: gone, hasProfile: false, rank: 1, points: 512, href: "/u/u6" }] }));
    expect(out).not.toMatch(/game-face|<a /);
    expect(out).toContain('aria-label="Cuenta eliminada, puesto 1, 512 puntos"');
  });
  it("tampoco hay círculo vacío en la actividad ni en la gente", () => {
    expect(html(h(ActivityCard, { who: gone, title: "Running", detail: "52 min", href: "/w/1", reactions: null }))).not.toContain("game-face");
    expect(html(h(PersonRow, { who: gone }))).not.toContain("game-face");
  });
});
