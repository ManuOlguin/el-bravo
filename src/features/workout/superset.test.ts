import { describe, expect, it } from "vitest";
import {
  cardSuperset, isRoundRest, joinNext, joinedToNext, membersAt, nextToDo, normalizeSupersets, playOrder, restAfter, roundOf, setSupersetRest,
  splitAfter, startedRest, supersetNumbers, supersetRestAt, type Superset,
} from "./superset";
import { upNextText } from "./format";

type Set_ = { key: string; kind: string; completed: boolean; completedAt: number | null; restSeconds: number | null };
type Ex = { key: string; restSeconds: number | null; superset?: Superset | null; sets: Set_[] };

/** "w12" = un calentamiento y dos series. Claves: `A.w1`, `A.1`, `A.2`. */
function ex(key: string, group: number | null, work: number, { warmups = 0, rest = 60, groupRest = 90 } = {}): Ex {
  const set = (name: string, kind: string): Set_ => ({ key: `${key}.${name}`, kind, completed: false, completedAt: null, restSeconds: null });
  return {
    key,
    restSeconds: rest,
    superset: group === null ? null : { group, restSeconds: groupRest },
    sets: [...Array.from({ length: warmups }, (_, i) => set(`w${i + 1}`, "warmup")), ...Array.from({ length: work }, (_, i) => set(String(i + 1), "normal"))],
  };
}
const solo = (keys: string) => [...keys].map((k) => ex(k, null, 3));
/** "A1 B1 C-" → grupos. */
const groups = (list: Ex[]) => list.map((e) => `${e.key}${e.superset?.group ?? "-"}`).join(" ");
const of = (text: string) => text.split(" ").map((t) => ex(t[0], t[1] === "-" ? null : Number(t[1]), 3));
let clock = 1000;
const tick = (list: Ex[], ...keys: string[]) =>
  keys.reduce((l, k) => l.map((e) => ({ ...e, sets: e.sets.map((s) => (s.key === k ? { ...s, completed: !s.completed, completedAt: s.completed ? null : ++clock } : s)) })), list);
const keys = (list: Ex[]) => playOrder(list).map((x) => x.set.key).join(" ");
const at = (list: Ex[], key: string) => list.flatMap((e) => e.sets).find((s) => s.key === key)!.completedAt!;

describe("normalizeSupersets", () => {
  it.each([
    ["sin superseries no cambia nada", "A- B-", "A- B-"],
    ["la que ya está bien queda igual", "A1 B1 C-", "A1 B1 C-"],
    ["quien queda solo sale", "A1 B-", "A- B-"],
    ["el que se fue lejos sale y los demás siguen", "A1 B1 C- D1", "A1 B1 C- D-"],
    ["uno en el medio de dos la deshace", "A1 X- B1", "A- X- B-"],
    ["uno en el medio de tres deja unidos a los que siguen juntos", "A1 X- B1 C1", "A- X- B1 C1"],
    ["partida en dos partes de dos, son dos superseries", "A1 B1 X- C1 D1", "A1 B1 X- C2 D2"],
    ["dos distintas y seguidas no se mezclan", "A1 B1 C2 D2", "A1 B1 C2 D2"],
  ])("%s", (_, before, after) => expect(groups(normalizeSupersets(of(before)))).toBe(after));

  it("sin nada que corregir devuelve la misma lista", () => {
    const list = of("A1 B1 C-");
    expect(normalizeSupersets(list)).toBe(list);
  });

  it("acepta borradores de antes, sin el campo", () => {
    const old = solo("AB").map((e) => ({ ...e, superset: undefined }));
    expect(normalizeSupersets(old)).toBe(old);
    expect(keys(old)).toBe("A.1 A.2 A.3 B.1 B.2 B.3");
  });

  it("el descanso es uno solo: el del primero", () => {
    const [a, b] = of("A1 B1");
    expect(normalizeSupersets([a, { ...b, superset: { group: 1, restSeconds: 5 } }])[1].superset).toEqual({ group: 1, restSeconds: 90 });
  });
});

describe("unir y separar", () => {
  it("unir toma el descanso del último y no toca el de cada uno", () => {
    const [a, b] = solo("AB");
    const list = joinNext([a, { ...b, restSeconds: 120 }], 0);
    expect(list.map((e) => e.superset)).toEqual([{ group: 1, restSeconds: 120 }, { group: 1, restSeconds: 120 }]);
    expect(list.map((e) => e.restSeconds)).toEqual([60, 120]);
    expect(splitAfter(list, 0).map((e) => [e.superset, e.restSeconds])).toEqual([[null, 60], [null, 120]]);
  });

  it("el tercero se suma por arriba o por abajo, con el descanso que ya había", () => {
    const two = setSupersetRest(joinNext(solo("ABC"), 0), 0, 45);
    expect(groups(joinNext(two, 1))).toBe("A1 B1 C1");
    expect(joinNext(two, 1)[2].superset).toEqual({ group: 1, restSeconds: 45 });
    expect(groups(joinNext(joinNext(solo("ABC"), 1), 0))).toBe("A1 B1 C1");
  });

  it("unir dos superseries las hace una", () => {
    expect(groups(joinNext(of("A1 B1 C2 D2"), 1))).toBe("A1 B1 C1 D1");
  });

  it("separar corta ese enganche: los que siguen unidos de cada lado quedan unidos", () => {
    expect(groups(splitAfter(of("A1 B1 C1"), 1))).toBe("A1 B1 C-");
    expect(groups(splitAfter(of("A1 B1 C1"), 0))).toBe("A- B2 C2");
    expect(groups(splitAfter(of("A1 B1 C1 D1"), 1))).toBe("A1 B1 C2 D2");
    expect(splitAfter(of("A1 B1 C1 D1"), 1, 30)[3].superset!.restSeconds).toBe(30);
  });

  it("donde no hay nada que unir o separar no hace nada", () => {
    const list = of("A1 B1 C-");
    expect(joinNext(list, 0)).toBe(list);
    expect(joinNext(list, 2)).toBe(list);
    expect(joinNext(list, -1)).toBe(list);
    expect(splitAfter(list, 1)).toBe(list);
  });
});

it("lo que muestra cada tarjeta y cómo se guarda", () => {
  const list = of("Z- A4 B4 C4 D7 E7");
  expect(list.map((_, i) => supersetRestAt(list, i))).toEqual([null, 0, 0, 90, 0, 90]);
  expect(list.map((_, i) => joinedToNext(list, i))).toEqual([false, true, true, false, true, false]);
  expect(supersetNumbers(list)).toEqual([null, 1, 1, 1, 2, 2]);
  expect(supersetNumbers(of("A4 B-"))).toEqual([null, null]);
  expect(membersAt(list, 2)?.map((e) => e.key)).toEqual(["A", "B", "C"]);
  expect(membersAt(list, 0)).toBeNull();
});

describe("rondas", () => {
  it("iguales: una de cada uno", () => {
    expect(keys([ex("A", 1, 2), ex("B", 1, 2), ex("C", null, 2)])).toBe("A.1 B.1 A.2 B.2 C.1 C.2");
  });

  it("4 y 3: la que sobra se hace sola y después se descansa", () => {
    let list = [ex("A", 1, 4), ex("B", 1, 3)];
    expect(keys(list)).toBe("A.1 B.1 A.2 B.2 A.3 B.3 A.4");
    expect(restAfter(list, "A.4")).toBe(90);
    list = tick(list, "A.1", "B.1", "A.2", "B.2", "A.3", "B.3");
    expect(nextToDo(list)?.set.key).toBe("A.4");
  });

  it("los calentamientos van antes, solos y con el descanso del ejercicio", () => {
    const list = [ex("A", 1, 2, { warmups: 2 }), ex("B", 1, 2, { warmups: 1, rest: 30 })];
    expect(keys(list)).toBe("A.w1 A.w2 B.w1 A.1 B.1 A.2 B.2");
    expect(restAfter(list, "A.w1")).toBe(60);
    expect(restAfter(list, "B.w1")).toBe(30);
    expect(roundOf(list, "A.w1")).toBeNull();
    // La ronda 1 de A es su primera serie que no es calentamiento.
    expect(roundOf(list, "A.1")?.map((s) => s.key)).toEqual(["A.1", "B.1"]);
  });

  it("aproximación, drop y al fallo cuentan para las rondas", () => {
    const a = ex("A", 1, 3);
    a.sets.forEach((s, i) => (s.kind = ["approach", "drop", "failure"][i]));
    expect(keys([a, ex("B", 1, 3)])).toBe("A.1 B.1 A.2 B.2 A.3 B.3");
  });

  it("de tres se descansa recién después del último", () => {
    let list = [ex("A", 1, 2), ex("B", 1, 1), ex("C", 1, 2)];
    expect(keys(list)).toBe("A.1 B.1 C.1 A.2 C.2");
    for (const [key, rest] of [["A.1", 0], ["B.1", 0], ["C.1", 90], ["A.2", 0], ["C.2", 90]] as const) {
      expect(nextToDo(list)?.set.key).toBe(key);
      expect(restAfter(list, key)).toBe(rest);
      list = tick(list, key);
    }
    expect(nextToDo(list)).toBeNull();
  });

  it("en cualquier orden, descansa una vez: cuando no falta ninguna de la ronda", () => {
    let list = [ex("A", 1, 2), ex("B", 1, 2)];
    expect(restAfter(list, "B.1")).toBe(0);
    list = tick(list, "B.1");
    expect(nextToDo(list)?.set.key).toBe("A.1");
    expect(restAfter(list, "A.1")).toBe(90);
    // Adelantarse a la ronda 2 sin cerrar la 1 tampoco descansa ni pierde la que toca.
    list = tick(list, "B.2");
    expect(nextToDo(list)?.set.key).toBe("A.1");
    expect(restAfter(list, "A.2")).toBe(90);
  });

  it("destildar abre la ronda: corta el descanso que empezó y vuelve a tocar esa", () => {
    let list = tick([ex("A", 1, 2), ex("B", 1, 2)], "A.1", "B.1");
    const rest = at(list, "B.1");
    expect(isRoundRest(list, rest)).toBe(true);
    expect(startedRest(list, "A.1", rest)).toBe(true);
    expect(startedRest(list, "A.2", rest)).toBe(false);
    list = tick(list, "A.1");
    expect(nextToDo(list)?.set.key).toBe("A.1");
    expect(restAfter(list, "A.1")).toBe(90);
  });

  it("suelto, el descanso es de la serie que lo empezó", () => {
    const list = tick([ex("A", null, 2)], "A.1", "A.2");
    expect(restAfter(list, "A.1")).toBe(60);
    expect(startedRest(list, "A.1", at(list, "A.2"))).toBe(false);
    expect(startedRest(list, "A.2", at(list, "A.2"))).toBe(true);
    expect(isRoundRest(list, at(list, "A.2"))).toBe(false);
  });

  it("sumar o quitar series y ejercicios a mitad de camino", () => {
    const list = tick([ex("A", 1, 2), ex("B", 1, 2)], "A.1", "B.1", "A.2");
    const more = list.map((e) => (e.key === "A" ? { ...e, sets: [...e.sets, { ...e.sets[0], key: "A.3", completed: false }] } : e));
    expect(nextToDo(more)?.set.key).toBe("B.2");
    expect(nextToDo(tick(more, "B.2"))?.set.key).toBe("A.3");
    // Sin la serie que faltaba, la ronda 2 es solo la de A.
    const less = list.map((e) => (e.key === "B" ? { ...e, sets: e.sets.slice(0, 1) } : e));
    expect(restAfter(less, "A.2")).toBe(90);
    // Sin B, A sigue solo, con su descanso.
    const alone = normalizeSupersets(list.slice(0, 1));
    expect(restAfter(alone, "A.2")).toBe(60);
    const empty = [list[0], { ...list[1], sets: [] }];
    expect(restAfter(empty, "A.1")).toBe(90);
  });
});

describe("los textos", () => {
  it("la tarjeta muestra el descanso solo en la última, y la hoja dice cuándo es", () => {
    const two = [ex("A", 1, 2), ex("B", 1, 2), ex("C", null, 2)];
    expect(cardSuperset(two, 0)).toEqual({ shown: 0, restSeconds: 90, text: "1:30, al terminar los dos" });
    expect(cardSuperset(two, 1)?.shown).toBe(90);
    expect(cardSuperset(two, 2)).toBeNull();
    expect(cardSuperset(of("A1 B1 C1"), 0)?.text).toBe("1:30, al terminar la ronda");
    expect(cardSuperset([ex("A", 1, 2, { groupRest: 0 }), ex("B", 1, 2, { groupRest: 0 })], 0)?.text).toBe("Sin descanso");
  });
  it("lo que sigue: lo anotado, o lo de la vez pasada, o nada", () => {
    const none = { weightKg: null, reps: null, durationSeconds: null };
    expect(upNextText({ ...none, weightKg: 62.5, reps: 8 })).toBe("62,5 × 8");
    expect(upNextText(none, { ...none, weightKg: 60, reps: 10 })).toBe("60 × 10");
    expect(upNextText({ ...none, reps: 12 })).toBe("12 reps");
    expect(upNextText(none)).toBe("");
  });
});
