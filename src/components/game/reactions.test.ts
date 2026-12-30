import { describe, expect, it } from "vitest";
import { DETAIL_FIT, joinNames, reactionLabel, reactionPills, ROW_FIT, SUGGESTED_REACTIONS } from "./reactions";

it("joinNames", () => {
  expect([joinNames([]), joinNames(["Nacho"]), joinNames(["Nacho", "Lu"]), joinNames(["Nacho", "Maca", "Lu"])]).toEqual(["", "Nacho", "Nacho y Lu", "Nacho, Maca y Lu"]);
});

describe("reactionPills", () => {
  const on = (emoji: string, count: number) => ({ emoji, count });
  const five = [on("🔥", 5), on("💪", 4), on("👏", 3), on("😂", 2), on("🐐", 1)];
  const shown = (r: ReturnType<typeof reactionPills>) => r.pills.map((p) => p.emoji);

  it("sin reacciones van las sugeridas, sin número; en lo tuyo, nada", () => {
    const r = reactionPills({ reactions: [], mine: [], suggested: SUGGESTED_REACTIONS, fit: ROW_FIT });
    expect(r).toEqual({
      pills: [
        { emoji: "💪", count: 0, pressed: false, narrowHidden: false },
        { emoji: "🔥", count: 0, pressed: false, narrowHidden: false },
      ],
      more: 0,
      moreNarrow: 0,
    });
    expect(r.pills.map(reactionLabel)).toEqual(["Reaccionar con 💪", "Reaccionar con 🔥"]);
    expect(reactionPills({ reactions: [], mine: [], suggested: [], fit: ROW_FIT }).pills).toEqual([]);
  });

  it("con una alcanza para que las sugeridas se vayan; las de cero no van", () => {
    expect(shown(reactionPills({ reactions: [on("👏", 1), on("😂", 0)], mine: [], suggested: SUGGESTED_REACTIONS, fit: ROW_FIT }))).toEqual(["👏"]);
  });

  it("respeta el orden que llega (la más usada primero) y marca las tuyas", () => {
    const r = reactionPills({ reactions: five.slice(0, 3), mine: ["💪"], suggested: [], fit: ROW_FIT });
    expect(r.pills.map((p) => [p.emoji, p.count, p.pressed])).toEqual([["🔥", 5, false], ["💪", 4, true], ["👏", 3, false]]);
    expect([r.more, r.moreNarrow]).toEqual([0, 0]);
    expect(reactionLabel(r.pills[1])).toBe("Reaccionar con 💪, 4");
  });

  it("en una lista entran cuatro (tres a 320 px) y el resto va en '+N'", () => {
    const r = reactionPills({ reactions: five, mine: ["🔥"], suggested: [], fit: ROW_FIT });
    expect(shown(r)).toEqual(["🔥", "💪", "👏", "😂"]);
    expect(r.pills.map((p) => p.narrowHidden)).toEqual([false, false, false, true]);
    expect([r.more, r.moreNarrow]).toEqual([1, 2]);
    // Con cuatro justas no hay "+N", salvo en el teléfono angosto.
    const four = reactionPills({ reactions: five.slice(0, 4), mine: [], suggested: [], fit: ROW_FIT });
    expect([four.more, four.moreNarrow]).toEqual([0, 1]);
  });

  it("la tuya siempre queda a la vista, también a 320 px", () => {
    const r = reactionPills({ reactions: five, mine: ["🐐"], suggested: [], fit: ROW_FIT });
    expect(shown(r)).toEqual(["🔥", "💪", "👏", "🐐"]);
    // A 320 px entran tres: se esconde 👏, no la tuya.
    expect(r.pills.map((p) => p.narrowHidden)).toEqual([false, false, true, false]);
    expect([r.more, r.moreNarrow]).toEqual([1, 2]);
  });

  it("tocar una que ya se ve no la cambia de lugar: el toque siguiente cae en la misma", () => {
    const four = five.slice(0, 4);
    const before = reactionPills({ reactions: four, mine: [], suggested: [], fit: ROW_FIT });
    const after = reactionPills({ reactions: four, mine: ["😂"], suggested: [], fit: ROW_FIT });
    expect(shown(after)).toEqual(shown(before));
    expect(after.pills.map((p) => p.narrowHidden)).toEqual([false, false, true, false]);
  });

  it("en el detalle entran diez (ocho a 320 px): dos renglones", () => {
    const twelve = Array.from("abcdefghijkl", (c, i) => on(c, 12 - i));
    const r = reactionPills({ reactions: twelve, mine: ["l"], suggested: [], fit: DETAIL_FIT });
    expect(shown(r)).toEqual(["a", "b", "c", "d", "e", "f", "g", "h", "i", "l"]);
    expect([r.more, r.moreNarrow]).toEqual([2, 4]);
    expect(reactionPills({ reactions: twelve.slice(0, 8), mine: [], suggested: [], fit: DETAIL_FIT })).toMatchObject({ more: 0, moreNarrow: 0 });
  });
});
