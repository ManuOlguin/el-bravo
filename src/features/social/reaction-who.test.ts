import { describe, expect, it } from "vitest";
import type { ReactionSummary } from "@/src/server/social/reaction-types";
import { whoFilters, whoRows } from "./reaction-who";

const me = { id: "me", name: "Fede" };
const nacho = { id: "n", name: "Nacho" };
const lu = { id: "l", name: null };
const summary: ReactionSummary = [
  { emoji: "🔥", count: 3, mine: true, users: [nacho, lu, me] },
  { emoji: "🐐", count: 1, mine: false, users: [nacho] },
  { emoji: "💪", count: 1, mine: true, users: [me] },
];

describe("quién reaccionó", () => {
  it("una fila por persona con todo lo que puso; vos primero y el resto en el orden del resumen", () => {
    expect(whoRows(summary, "me").map((r) => [r.user.id, r.you, r.emojis])).toEqual([
      ["me", true, ["🔥", "💪"]],
      ["n", false, ["🔥", "🐐"]],
      ["l", false, ["🔥"]],
    ]);
  });

  it("filtrado por un emoji: solo quienes lo pusieron, con ese emoji", () => {
    expect(whoRows(summary, "me", "🐐").map((r) => [r.user.id, r.emojis])).toEqual([["n", ["🐐"]]]);
    expect(whoRows(summary, "me", "🧉")).toEqual([]);
  });

  it("los filtros cuentan personas: todas, y las de cada emoji", () => {
    expect(whoFilters(summary)).toEqual([
      { emoji: null, count: 3 },
      { emoji: "🔥", count: 3 },
      { emoji: "🐐", count: 1 },
      { emoji: "💪", count: 1 },
    ]);
    expect(whoFilters([])).toEqual([{ emoji: null, count: 0 }]);
  });
});
