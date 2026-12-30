import { createElement as h } from "react";
import { renderToStaticMarkup as html } from "react-dom/server";
import { expect, it } from "vitest";
import type { BadgeChange } from "@/src/server/badges/types";
import { BadgeProgressStep } from "./BadgeProgressStep";
import { BadgesStep } from "./BadgesStep";

const change = (o: Partial<BadgeChange>): BadgeChange => ({
  code: "GYM_RAT", name: "Gym Rat", iconKey: "dumbbell", levelBefore: 1, levelAfter: 2, progressBefore: 90, progressAfter: 100, nextThreshold: 250, floor: 100, maxLevel: 4, ...o,
});
/** El rango de cada aro. */
const rings = (out: string) => [...out.matchAll(/class="badge-ring badge-rank" data-rank="(\d)"/g)].map((m) => Number(m[1]));

it("las que subieron se festejan con su aro y el nombre del rango", () => {
  const changes = [change({}), change({ code: "IMPARABLE", name: "Imparable", iconKey: "bolt", levelBefore: 0, levelAfter: 1, floor: 4 })];
  const out = html(h(BadgesStep, { step: { kind: "badges", changes } }));
  expect(rings(out)).toEqual([2, 1]);
  expect(out).toContain(">Plata<");
  expect(html(h(BadgesStep, { step: { kind: "badges", changes: [change({})] } }))).toContain("Gym Rat, Plata");
});

it("las que avanzaron, también: sin color si todavía no la ganaste", () => {
  const changes = [change({ levelBefore: 2 }), change({ code: "MARATONISTA", iconKey: "clock", levelBefore: 0, levelAfter: 0, progressAfter: 505, floor: 0, nextThreshold: 600, unit: { one: "min", many: "min" } })];
  const out = html(h(BadgeProgressStep, { step: { kind: "badgeProgress", changes } }));
  expect(rings(out)).toEqual([2, 0]);
  expect(out).toContain("Faltan 95 min para ganarla");
});
