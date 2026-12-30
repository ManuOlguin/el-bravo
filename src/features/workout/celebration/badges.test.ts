import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { expect, it } from "vitest";
import type { BadgeChange } from "@/src/server/badges/types";
import { BadgeProgressStep } from "./BadgeProgressStep";
import { BadgesStep } from "./BadgesStep";

const change = (o: Partial<BadgeChange>): BadgeChange => ({
  code: "GYM_RAT", name: "Gym Rat", iconKey: "dumbbell", levelBefore: 1, levelAfter: 2, progressBefore: 90, progressAfter: 100, nextThreshold: 250, maxLevel: 4, ...o,
});
/** Cada escudo, por su marca: ganado, de constancia (naranja) o todavía no (gris). */
const shields = (out: string) => [...out.matchAll(/<span aria-hidden="true" class="[^"]*badge-shield[^"]*"([^>]*)>/g)].map((m) => (m[1].includes("data-missing") ? "gris" : m[1].includes("data-streak") ? "naranja" : "verde"));

it("las que subieron se festejan con su escudo", () => {
  const changes = [change({}), change({ code: "IMPARABLE", name: "Imparable", iconKey: "bolt", levelBefore: 0, levelAfter: 1 })];
  expect(shields(html(h(BadgesStep, { step: { kind: "badges", changes } })))).toEqual(["verde", "naranja"]);
});

it("las que avanzaron, también: gris si todavía no la ganaste", () => {
  const changes = [change({ levelBefore: 2 }), change({ code: "MARATONISTA", iconKey: "clock", levelBefore: 0, levelAfter: 0, progressAfter: 505, nextThreshold: 600, unit: { one: "min", many: "min" } })];
  const out = html(h(BadgeProgressStep, { step: { kind: "badgeProgress", changes } }));
  expect(shields(out)).toEqual(["verde", "gris"]);
  expect(out).toContain("Faltan 95 min para ganarla");
});
