import { describe, expect, it } from "vitest";
import type { Who } from "@/src/components/ui";
import { duelView, type DuelInput, type DuelLine } from "./duel-view";

const person = (id: string, name: string, initials = name.slice(0, 2)): Who => ({ id, name, initials });
const maca = person("m", "Maca Suárez");
const nacho = person("n", "Nacho Paz");
const flor = person("f", "Flor");
const gone = person("g", "Cuenta eliminada", "");
const at = (who: Who, points: number) => ({ who, points });

const say = (line: DuelLine) => `${line.before ?? ""}${line.name ?? ""}${line.after ?? ""}`;
/** Lo que se lee, en orden. */
const read = (input: DuelInput) => {
  const v = duelView(input);
  if (!v) return null;
  return v.kind === "tie" ? [say(v.title), v.note] : [say(v.headline), v.gap, v.row && say(v.row.line)];
};
const duel = (input: DuelInput) => {
  const v = duelView(input);
  if (v?.kind !== "duel") throw new Error("no hay duelo");
  return v;
};

describe("contra quién", () => {
  it("el más cercano de adelante, y quien te sigue", () => {
    const input = { me: 380, rivals: [at(flor, 502), at(maca, 352), at(nacho, 490)] };
    expect(read(input)).toEqual(["Nacho te lleva", 110, "Maca te sigue a 28"]);
    expect(duel(input)).toMatchObject({ rival: nacho, leading: false, row: { who: maca } });
  });
  it("sin nadie atrás, el siguiente de adelante", () => {
    expect(read({ me: 240, rivals: [at(nacho, 243), at(flor, 330)] })).toEqual(["Nacho te lleva", 3, "Flor va más arriba, a 90"]);
  });
  it("dos adelante con los mismos puntos: ninguno va más arriba", () => {
    expect(read({ me: 240, rivals: [at(nacho, 280), at(flor, 280)] })).toEqual(["Nacho te lleva", 40, "Flor también te lleva 40"]);
  });
  it("yendo primero, el más cercano de atrás y el segundo perseguidor", () => {
    const input = { me: 410, rivals: [at(maca, 300), at(nacho, 406)] };
    expect(read(input)).toEqual(["Le llevás a Nacho", 4, "Después viene Maca, a 110"]);
    expect(duel(input).leading).toBe(true);
    expect(read({ me: 410, rivals: [at(maca, 400), at(nacho, 400)] })![2]).toBe("Nacho también viene a 10");
  });
  it("un solo rival: sin renglón", () => {
    expect(read({ me: 10, rivals: [at(nacho, 11)] })).toEqual(["Nacho te lleva", 1, null]);
    expect(read({ me: 11, rivals: [at(nacho, 10)] })).toEqual(["Le llevás a Nacho", 1, null]);
  });
  it("sin rivales no hay nada", () => expect(duelView({ me: 380, rivals: [] })).toBeNull());
  it("más de tres: el de adelante no se pierde detrás de los empates", () => {
    const tied = ["Ana", "Beto", "Caro"].map((n) => at(person(n, n), 200));
    const v = duel({ me: 200, rivals: [...tied, at(maca, 180), at(nacho, 240)] });
    expect(v.rival).toBe(nacho);
    expect(v.tied).toHaveLength(2);
    expect(say(v.row!.line)).toBe("Empatás con Ana, Beto y Caro en 200");
  });
  it("cuenta eliminada: el nombre entero", () => expect(say(duel({ me: 1, rivals: [at(gone, 5)] }).headline)).toBe("Cuenta eliminada te lleva"));
});

describe("empates", () => {
  it("parcial: tu cara y la del empatado contra quien va adelante", () => {
    const input = { me: 200, rivals: [at(maca, 200), at(nacho, 240)] };
    expect(read(input)).toEqual(["Nacho les lleva", 40, "Empatás con Maca en 200"]);
    expect(duel(input).tied).toEqual([maca]);
  });
  it("parcial en la punta", () => {
    expect(read({ me: 200, rivals: [at(maca, 200), at(nacho, 180)] })).toEqual(["Le llevan a Nacho", 20, "Empatás con Maca en 200"]);
  });
  it("total", () => {
    const input = { me: 120, rivals: [at(maca, 120), at(nacho, 120), at(flor, 120)] };
    expect(duelView(input)).toMatchObject({ kind: "tie", start: false, who: [maca, nacho, flor] });
    expect(read(input)).toEqual(["Empatados en 120", null]);
  });
  it("todos en cero: la largada", () => {
    const input = { me: 0, rivals: [at(maca, 0), at(nacho, 0)] };
    expect(duelView(input)).toMatchObject({ kind: "tie", start: true });
    expect(read(input)).toEqual(["Nadie sumó todavía", "El primero que entrene pasa adelante."]);
  });
  it("vos en cero y alguien ya sumó: hay duelo", () => expect(read({ me: 0, rivals: [at(maca, 0), at(nacho, 58)] })!.slice(0, 2)).toEqual(["Nacho les lleva", 58]));
});

describe("festejo", () => {
  const moves = (before: number, me: number, ...rivals: DuelInput["rivals"]) => {
    const v = duelView({ me, before, rivals })!;
    return v.kind === "tie" ? v.motion : [v.motion, v.from, v.gap];
  };
  it("la diferencia baja", () => expect(moves(380, 438, at(nacho, 490))).toEqual(["count", 110, 52]));
  it("lo pasaste y quedaste primero: cambian de lado", () => expect(moves(380, 438, at(nacho, 400))).toEqual(["cross", 20, 38]));
  it("lo pasaste y hay otro adelante: entra el próximo", () => expect(moves(240, 262, at(nacho, 243), at(flor, 330))).toEqual(["arrive", 90, 68]));
  it("despegarte de un empate también es pasar", () => expect(moves(200, 222, at(maca, 200))).toEqual(["cross", 0, 22]));
  it("si el rival es el mismo de antes, no vuelve a entrar", () => {
    expect(moves(200, 222, at(maca, 200), at(nacho, 240))).toEqual(["count", 40, 18]);
    expect(moves(100, 120, at(nacho, 90))).toEqual(["count", 10, 30]);
  });
  it("alcanzaste al de antes: el próximo es otro", () => expect(moves(90, 120, at(nacho, 120), at(flor, 150))).toEqual(["arrive", 60, 30]));
  it("quedaste empatado con todos: se juntan", () => expect(moves(90, 120, at(nacho, 120))).toBe("gather"));
  it("sin cambio no se mueve", () => {
    expect(moves(100, 100, at(nacho, 120))).toEqual([null, null, 20]);
    expect(moves(100, 100, at(nacho, 100))).toBeNull();
  });
});

describe("Al de arriba (`hideNumbers`)", () => {
  const hideNumbers = true;
  it("la diferencia con quien tenés adelante, y nada de los demás", () => {
    const input = { me: 380, hideNumbers, rivals: [at(flor, 512), at(nacho, 490), at(maca, 372)] };
    expect(read(input)).toEqual(["Nacho te lleva", 110, null]);
    expect(JSON.stringify(duelView(input))).not.toMatch(/Flor|Maca|490|512|372|132/);
  });
  it("el empate se dice sin puntos", () => {
    expect(read({ me: 200, hideNumbers, rivals: [at(maca, 200)] })).toEqual(["Empatás con Maca", null]);
    expect(read({ me: 200, hideNumbers, rivals: [at(maca, 200), at(nacho, 240)] })).toEqual(["Nacho les lleva", 40, "Empatás con Maca"]);
    expect(read({ me: 0, hideNumbers, rivals: [at(maca, 0)] })).toEqual(["Empatás con Maca", null]);
  });
  it("yendo primero: sin rival y sin cifra", () => {
    const input = { me: 380, before: 350, hideNumbers, rivals: [at(nacho, 370)] };
    expect(read(input)).toEqual(["Vas primero.", null]);
    expect(duelView(input)).toMatchObject({ kind: "tie", who: [], motion: null });
  });
  it("en el festejo cuenta la diferencia con el de arriba", () => expect(duel({ me: 438, before: 380, hideNumbers, rivals: [at(nacho, 490), at(maca, 400)] })).toMatchObject({ motion: "count", from: 110, gap: 52 }));
});
