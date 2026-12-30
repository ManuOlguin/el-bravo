import { describe, expect, it } from "vitest";
import type { SeasonPageData } from "../results-data";
import { deliveryOf } from "./build";

const who = (id: string, name: string, you = false) => ({ id, name, initials: name[0], you });
const row = (id: string, name: string, rank: number, points: number, you = false) => ({
  userId: id, who: who(id, name, you), shortName: name.split(" ")[0], hasProfile: true, state: "active", rank, points,
  weeks: [{}, {}, {}, {}], totalDays: 12, stats: { weeksGoalMet: 4, bestStreak: 4 },
});
const page = (rows: unknown[], awards: unknown[] = []) =>
  ({
    group: { id: "g", name: "Los Bravos" }, season: { id: "s", name: "Primavera" }, board: { rows }, awards,
    stats: { participants: rows.length, activities: 1, minutes: 60 },
  }) as unknown as SeasonPageData;

describe("deliveryOf", () => {
  it("quién ganó: otra persona, vos, un empate, nadie", () => {
    const line = (...rows: unknown[]) => {
      const { winner } = deliveryOf(page(rows));
      return winner && [winner.names, winner.line, winner.points].join(" ");
    };
    expect(line(row("n", "Nacho Paz", 1, 412), row("f", "Fede", 2, 288, true))).toBe("Nacho ganó Primavera 412 puntos");
    expect(line(row("f", "Fede", 1, 1, true))).toBe("Vos ganaste Primavera 1 punto");
    expect(line(row("n", "Nacho Paz", 1, 9), row("f", "Fede", 1, 9, true))).toBe("Vos y Nacho ganaron Primavera 9 puntos");
    expect(line(row("n", "Nacho Paz", 1, 0))).toBeNull();
  });
  it("tu temporada: puesto, semanas, días y racha; sin haber competido no va", () => {
    const me = deliveryOf(page([row("f", "Fede", 4, 288, true)])).me!;
    expect(me.lines).toEqual(["4.º, con 288 puntos", "Cumpliste las 4 semanas", "12 días · mejor racha, 4"]);
    expect(me.share).toBe("Terminé 4.º en Primavera, con 288 puntos.");
    expect(deliveryOf(page([row("n", "Nacho", 1, 9)])).me).toBeNull();
  });
  it("cada premio dice a quién, con cuánto y qué suma", () => {
    const w = (id: string, name: string, you = false) => ({ who: who(id, name, you), hasProfile: true, value: 14 });
    const [solo, tie, honor, none] = deliveryOf(
      page([], [
        { awardType: "most_days", bonusPoints: 10, winners: [w("n", "Nacho Paz")] },
        { awardType: "most_days", bonusPoints: 10, winners: [w("n", "Nacho Paz"), w("f", "Fede", true)] },
        { awardType: "most_days", bonusPoints: 0, winners: [w("n", "Nacho Paz")] },
        { awardType: "most_days", bonusPoints: 10, winners: [] },
      ])
    ).awards;
    expect([solo.names, solo.value, solo.reward]).toEqual(["Nacho", "14 días", "+10 puntos"]);
    expect([tie.names, tie.reward]).toEqual(["Vos y Nacho", "+10 puntos cada uno"]);
    expect([honor.reward, honor.honor]).toEqual(["De honor, sin puntos", true]);
    expect([none.names, none.value, none.reward]).toEqual(["Sin ganador", null, ""]);
  });
  it("los números de la apertura, en singular si es uno", () => {
    expect(deliveryOf(page([row("f", "Fede", 1, 9, true)])).facts.map((f) => `${f.value} ${f.label}`)).toEqual(["4 semanas", "1 persona", "1 entrenamiento", "1 hora"]);
  });
});
