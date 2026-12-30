import { describe, expect, it } from "vitest";
import { blindRows, meFirst } from "./blind";

const rows = [{ who: { id: "fede", you: true } }, { who: { id: "flor" } }, { who: { id: "nacho" } }];
const ids = (l: { who: { id: string } }[]) => l.map((r) => r.who.id);

describe("tabla tapada", () => {
  it("chase: el de arriba y vos salen de la lista de los demás", () => {
    const t = blindRows({ rows, above: { userId: "nacho", gap: 110 } });
    expect([t.above?.who.id, t.me?.who.id, ids(t.others)]).toEqual(["nacho", "fede", ["flor"]]);
  });
  it("hidden, o yendo primero: sin nadie arriba", () => {
    const t = blindRows({ rows, above: null });
    expect([t.above, ids(t.others)]).toEqual([null, ["flor", "nacho"]]);
  });
  it("si no participás, están todos", () => expect(ids(blindRows({ rows: rows.slice(1), above: null }).others)).toEqual(["flor", "nacho"]));
  it("la hoja te pone primero y deja el resto igual", () => expect(ids(meFirst([rows[1], rows[0], rows[2]]))).toEqual(["fede", "flor", "nacho"]));
});
