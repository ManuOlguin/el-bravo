import { describe, expect, it } from "vitest";
import { groupExercises, toGroupView, visibleGroups, type CurationExercise } from "./groups";

const ex = (id: string, name: string, o: Partial<CurationExercise> = {}): CurationExercise => ({
  id, name, nameEn: null, createdByUserId: `u-${id}`, creatorName: "Usuario", source: "user",
  equipment: "machine", measureType: "reps", tracksWeight: true, muscles: [], aliases: [],
  curationStatus: "pending", curationIgnoredUsers: null, routineIds: [], activityIds: [], ...o,
});
const ids = (gs: ReturnType<typeof groupExercises>) => gs.map((g) => g.members.map((m) => m.id).sort());

describe("groupExercises", () => {
  it("agrupa por nombre normalizado (mayúsculas, acentos, signos)", () => {
    expect(ids(groupExercises([ex("a", "Remo Hammer"), ex("b", "remo hámmer"), ex("c", "Remo-Hammer!"), ex("d", "Sentadilla búlgara")]))).toEqual([
      ["a", "b", "c"],
      ["d"],
    ]);
  });

  it("une nombres a distancia ≤ 1 (de 5 letras o más), también en cadena", () => {
    const g = groupExercises([ex("a", "Remo Hammer"), ex("b", "Remo Hamer"), ex("c", "Remo Hamr"), ex("d", "Curl"), ex("e", "Curo")]);
    expect(ids(g)).toEqual([["a", "b", "c"], ["d"], ["e"]]);
  });

  it("une por nombre en inglés o alias", () => {
    const g = groupExercises([
      ex("a", "Remo Hammer", { nameEn: "Hammer Row" }),
      ex("b", "hammer row"),
      ex("c", "Remo unilateral", { aliases: ["remo hammer a una mano"] }),
      ex("d", "Remo hammer a una mano"),
    ]);
    expect(ids(g).sort()).toEqual([["a", "b"], ["c", "d"]]);
  });

  it("un nombre que normaliza a vacío no se agrupa con nada", () => {
    expect(ids(groupExercises([ex("a", "???"), ex("b", "!!!"), ex("c", "Remo Hammer")]))).toHaveLength(3);
  });

  it("no une ejercicios distintos con más de una letra de diferencia", () => {
    expect(ids(groupExercises([ex("a", "Press Arnold"), ex("b", "Press Militar")]))).toHaveLength(2);
  });

  it("uso: usuarios distintos, rutinas y entrenamientos sin repetir; ordena por uso", () => {
    const g = groupExercises([
      ex("a", "Remo Hammer", { createdByUserId: "ana", creatorName: "Ana", routineIds: ["r1"], activityIds: ["w1", "w2"], source: "ai" }),
      ex("b", "Remo Hamer", { createdByUserId: "ana", creatorName: "Ana", routineIds: ["r1"], activityIds: ["w2", "w3"] }),
      ex("c", "Vuelos laterales", { createdByUserId: "beto" }),
      ex("d", "vuelos laterales", { createdByUserId: "caro" }),
    ]);
    expect(g.map((x) => [x.key, x.usage])).toEqual([
      ["vuelos laterales", { users: 2, routines: 0, workouts: 0 }],
      ["remo hamer", { users: 1, routines: 1, workouts: 3 }],
    ]);
    expect(g[1]).toMatchObject({ creators: [{ id: "ana", name: "Ana" }], aiCount: 1, names: ["Remo Hamer", "Remo Hammer"] });
  });

  it("key = nombre normalizado más repetido; hash estable sin importar el orden y distinto si cambia el grupo", () => {
    const a = ex("a", "Remo Hammer");
    const b = ex("b", "remo hammer");
    const [g1] = groupExercises([a, b]);
    const [g2] = groupExercises([b, a]);
    expect(g1.key).toBe("remo hammer");
    expect(g1.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(g2.hash).toBe(g1.hash);
    const [g3] = groupExercises([a, b, ex("c", "Remo Hamer")]);
    expect(g3.key).toBe("remo hammer");
    expect(g3.hash).not.toBe(g1.hash);
    const [g4] = groupExercises([a, { ...b, muscles: [{ slug: "espalda", percentage: 100 }] }]);
    expect(g4.hash).not.toBe(g1.hash);
    const [g5] = groupExercises([{ ...a, activityIds: ["w9"] }, b]);
    expect(g5.hash).toBe(g1.hash); // el uso no invalida la sugerencia
  });
});

describe("visibleGroups", () => {
  const ign = (users: number) => ({ curationStatus: "ignored" as const, curationIgnoredUsers: users });

  it("un grupo ignorado se oculta hasta que lo usa otro usuario; una variante del mismo usuario no lo revive", () => {
    const base = [ex("a", "Remo Hammer", { createdByUserId: "ana", ...ign(1) })];
    expect(visibleGroups(groupExercises(base))).toEqual([]);
    expect(visibleGroups(groupExercises([...base, ex("b", "Remo Hamer", { createdByUserId: "ana" })]))).toEqual([]);
    const back = visibleGroups(groupExercises([...base, ex("c", "remo hammer", { createdByUserId: "beto" })]));
    expect(back.map((g) => g.status)).toEqual(["resurfaced"]);
  });

  it("sin ignorados el grupo está pendiente", () => {
    expect(visibleGroups(groupExercises([ex("a", "Remo Hammer")])).map((g) => g.status)).toEqual(["pending"]);
  });
});

describe("toGroupView", () => {
  it("cambia ids de uso por conteos y tolera curationIgnoredUsers null", () => {
    const [g] = groupExercises([ex("a", "Remo Hammer", { routineIds: ["r1", "r2"], activityIds: ["w1"] })]);
    const v = toGroupView(g);
    expect(v.members[0]).toMatchObject({ id: "a", routines: 2, workouts: 1, curationIgnoredUsers: null });
    expect(v.members[0]).not.toHaveProperty("routineIds");
  });
});
