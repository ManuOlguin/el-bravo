import { describe, expect, it } from "vitest";
import type { Board, BoardRow } from "./board";
import type { SeasonAwardView } from "./results-data";
import { awardProps, openedNote, podiumEntries } from "./results-view";

const who = (id: string, name: string) => ({ id, name, initials: name[0] });
const row = (id: string, name: string, rank: number | null, points: number | null) => ({ userId: id, who: who(id, name), shortName: name.split(" ")[0], hasProfile: true, rank, points }) as BoardRow;
const board = (rows: BoardRow[]) => ({ rows }) as Board;

describe("resultados", () => {
  it("el podio son los tres primeros, con el nombre de pila y sin los días de la semana", () => {
    const e = podiumEntries(board([row("a", "Ana Paz", 1, 30), row("b", "Beto", 2, 20), row("c", "Caro", 2, 20), row("d", "Dani", 4, 1)]));
    expect(e.map((x) => [x.who.name, x.rank, x.points])).toEqual([["Ana", 1, 30], ["Beto", 2, 20], ["Caro", 2, 20]]);
    expect(e.every((x) => x.weekDays === undefined)).toBe(true);
  });
  it("quién los abrió se dice solo si se sabe", () => {
    expect(openedNote({ ...who("a", "Ana Paz"), you: true })).toBe("Todavía no se publicaron. El grupo ve que los abriste.");
    expect(openedNote(who("a", "Ana Paz"))).toBe("Todavía no se publicaron. El grupo ve que Ana Paz los abrió.");
    expect(openedNote(null)).toBe("Todavía no se publicaron.");
  });
  it("sin puestos o puntos a la vista no hay podio", () => {
    expect(podiumEntries(board([row("a", "Ana", null, null), row("b", "Beto", 1, null)]))).toEqual([]);
  });
  it("cada ganador lleva a su perfil, salvo una cuenta eliminada o en la entrega", () => {
    const award: SeasonAwardView = {
      awardType: "most_days",
      bonusPoints: 10,
      winners: [{ who: who("a", "Ana"), hasProfile: true, value: 14 }, { who: who("x", "Cuenta eliminada"), hasProfile: false, value: 14 }],
    };
    expect(awardProps(award).winners?.map((w) => [w.href, w.value])).toEqual([["/u/a", "14 días"], [undefined, "14 días"]]);
    expect(awardProps(award, false).winners?.every((w) => !w.href)).toBe(true);
  });
});
