import { beforeEach, expect, it } from "vitest";
import { forgetReadHere, markReadHere, readTogether, withReadHere } from "./read-here";

const n = (id: string, over: { type?: string; href?: string; read?: boolean } = {}) => ({ id, type: "new_follower", href: "/u/1", read: false, ...over });

beforeEach(() => forgetReadHere(["a", "b", "c"]));

it("una lista guardada de antes de entrar se muestra con lo leído acá", () => {
  const stale = [n("a"), n("b")];
  expect(withReadHere(stale)).toEqual(stale);
  markReadHere(["a"]);
  expect(withReadHere(stale).map((i) => i.read)).toEqual([true, false]);
});

it("si no se pudo guardar, vuelve a figurar como nueva; lo que ya vino leído queda leído", () => {
  markReadHere(["a", "b"]);
  forgetReadHere(["a"]);
  expect(withReadHere([n("a"), n("b"), n("c", { read: true })]).map((i) => i.read)).toEqual([false, true, true]);
});

it("las reacciones de un mismo entrenamiento se leen juntas; el resto, de a una", () => {
  const items = [
    n("a", { type: "reaction_received", href: "/workout/1" }),
    n("b", { type: "reaction_received", href: "/workout/1" }),
    n("c", { type: "reaction_received", href: "/workout/2" }),
    n("d", { type: "friend_workout", href: "/workout/1" }),
    n("e"),
    n("f"),
  ];
  expect(readTogether(items, items[0])).toEqual(["a", "b"]);
  expect(readTogether(items, items[4])).toEqual(["e"]);
});
