import { expect, it } from "vitest";
import type { ResultRow } from "@/src/server/scoring/disqualify";
import { awardLines, changedRows } from "./result-change";

const row = (userId: string, rank: number | null, points: number, state: ResultRow["state"] = "active"): ResultRow => ({ userId, name: userId, state, rank, points });

it("solo quienes cambian de puesto o de puntos, con lo de antes; a quien se le anulan no", () => {
  const before = [row("Ana", 1, 90), row("Beto", 2, 80), row("Caro", 3, 70), row("Eva", null, 40, "left")];
  const after = [row("Ana", 1, 90), row("Caro", 2, 75), row("Eva", null, 40, "left"), row("Beto", null, 0, "disqualified")];
  expect(changedRows({ before, after, awards: [] })).toEqual([{ userId: "Caro", text: "2.º Caro, 75 puntos", was: "Antes, 3.º con 70" }]);
  expect(changedRows({ before, after: before, awards: [] })).toEqual([]);
});

it("dice con quién quedó cada premio que cambió, o que quedó sin ganador", () => {
  const w = (name: string) => ({ userId: name, name });
  expect(awardLines([{ name: "El más constante", winners: [w("Ana"), w("Beto")] }, { name: "El Piernas", winners: [] }])).toEqual([
    "«El más constante» queda para Ana y Beto",
    "«El Piernas» queda sin ganador",
  ]);
});
