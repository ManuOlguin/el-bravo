import { describe, expect, it } from "vitest";
import { winnersOf, winnersTitle, wonBy } from "./winners";

const w = (id: string, name: string, points = 300, you = false) => ({ who: { id, name, initials: name === "Cuenta eliminada" ? "" : name[0], you }, points });

describe("winners", () => {
  it("uno, vos o nadie", () => {
    expect(winnersTitle([w("n", "Nacho Peralta")])).toBe("Nacho ganó con 300 puntos");
    expect(winnersTitle([w("n", "Nacho Peralta", 1)])).toBe("Nacho ganó con 1 punto");
    expect(winnersTitle([w("f", "Fede Arrieta", 300, true)])).toBe("Ganaste con 300 puntos");
    expect(winnersTitle([])).toBeNull();
    expect(wonBy([w("n", "Nacho Peralta")])).toBe("ganó Nacho");
    expect(wonBy([w("f", "Fede Arrieta", 300, true)])).toBe("ganaste vos");
    expect(wonBy([])).toBe("nadie sumó puntos");
  });

  it("con empate van todos, y vos primero", () => {
    const tie = [w("n", "Nacho Peralta"), w("f", "Fede Arrieta", 300, true)];
    expect(winnersTitle(tie)).toBe("Vos y Nacho ganaron con 300 puntos");
    expect(wonBy(tie)).toBe("ganaron vos y Nacho");
    expect(wonBy([w("a", "Ana Paz"), w("b", "Beto Ruiz"), w("c", "Caro Gil")])).toBe("ganaron Ana, Beto y Caro");
  });

  it("con 0 puntos no ganó nadie, aunque compartan el primer puesto", () => {
    const row = (id: string, rank: number | null, points: number | null) => ({ who: w(id, id).who, rank, points });
    expect(winnersOf([row("a", 1, 0), row("b", 1, 0)])).toEqual([]);
    expect(winnersOf([row("a", 1, 40), row("b", 1, 40), row("c", 3, 0)]).map((x) => x.who.id)).toEqual(["a", "b"]);
    expect(winnersOf([row("a", null, null)])).toEqual([]);
  });

  it("una cuenta eliminada va entera", () => {
    expect(wonBy([w("x", "Cuenta eliminada")])).toBe("ganó Cuenta eliminada");
  });
});
