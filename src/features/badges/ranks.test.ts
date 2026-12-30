import { describe, expect, it } from "vitest";
import { byRank, nameParts, nextBadge, profileBadges, rankDate, rankName, stretch } from "./ranks";

const LEVELS = [10, 50, 150, 300].map((threshold, i) => ({ level: i + 1, threshold }));
const b = (code: string, progress: number) => {
  const level = LEVELS.filter((l) => l.threshold <= progress).length;
  return { code, level, progress, nextThreshold: LEVELS[level]?.threshold ?? null, levels: LEVELS };
};
const codes = (list: { code: string }[]) => list.map((x) => x.code);

it("rankName", () => expect([0, 1, 2, 3, 4, 7].map(rankName)).toEqual(["Sin ganar", "Bronce", "Plata", "Oro", "Platino", "Platino"]));

it("stretch arranca de cero en cada rango", () => {
  expect([0, 5, 10, 30, 49, 50, 100, 300].map((n) => Number(stretch(b("a", n)).toFixed(2)))).toEqual([0, 0.5, 0, 0.5, 0.97, 0, 0.5, 1]);
});

it("byRank: rango de mayor a menor, después la más cerca de subir y al final las que no ganó", () => {
  const list = [b("sin1", 0), b("empezada", 3), b("bronce", 12), b("oro", 160), b("sin2", 0), b("bronceCerca", 45), b("platino", 400), b("casi", 9), b("plata", 60)];
  expect(codes(byRank(list))).toEqual(["platino", "oro", "plata", "bronceCerca", "bronce", "casi", "empezada", "sin1", "sin2"]);
});

describe("profileBadges", () => {
  it("nueve como mucho, y completa con las empezadas: las que no tocó no van", () => {
    const many = Array.from({ length: 12 }, (_, i) => b(`g${i}`, 10 + i));
    expect(codes(profileBadges(many))).toEqual(["g11", "g10", "g9", "g8", "g7", "g6", "g5", "g4", "g3"]);
    expect(codes(profileBadges([b("nada", 0), b("poca", 2), b("ganada", 10), b("casi", 9)]))).toEqual(["ganada", "casi", "poca"]);
  });
  it("Foto o No Pasó va detrás de las otras ganadas", () => {
    expect(codes(profileBadges([b("FOTO_O_NO_PASO", 200), b("bronce", 10), b("casi", 9)]))).toEqual(["bronce", "FOTO_O_NO_PASO", "casi"]);
  });
});

it("nextBadge es la más cerca del Bronce, y sin nada empezado la primera del catálogo", () => {
  expect(nextBadge([b("a", 1), b("b", 7), b("FOTO_O_NO_PASO", 9)])?.code).toBe("b");
  expect(nextBadge([b("a", 0), b("b", 0)])?.code).toBe("a");
  expect(nextBadge([])).toBeNull();
});

it.each([
  ["El Persistente", "El Persistente", ""],
  ["De la Casa", "De la", "Casa"],
  ["A Full", "A Full", ""],
  ["Lunes sin Excusas", "", "Lunes sin Excusas"],
  ["Imparable", "", "Imparable"],
])("nameParts: %s", (name, glued, rest) => expect(nameParts(name)).toEqual({ glued, rest }));

it("rankDate lleva el año solo si no es el actual", () => {
  const TZ = "America/Argentina/Buenos_Aires";
  const now = new Date("2026-12-30T12:00:00Z");
  // 01:00 UTC del 15 todavía es 14 en Buenos Aires.
  expect(rankDate(new Date("2026-12-15T01:00:00Z"), TZ, now)).toBe("14 dic");
  expect(rankDate(new Date("2025-03-02T12:00:00Z"), TZ, now)).toBe("2 mar 2025");
});
