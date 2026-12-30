import { expect, it } from "vitest";
import { joinNote } from "./join-note";

it("quién entró, con el puesto solo si se sabe, y en segunda persona si sos vos", () => {
  const maca = { user: { id: "m", name: "Maca" }, since: "2026-11-30" };
  expect(joinNote({ ...maca, rank: 6 }, "yo")).toBe("Maca entró al grupo y arranca en el puesto 6, con lo que entrenó desde el 30 nov.");
  expect(joinNote({ ...maca, rank: null }, "yo")).toBe("Maca entró al grupo. Cuenta lo que entrenó desde el 30 nov.");
  expect(joinNote({ ...maca, rank: 6 }, "m")).toBe("Entraste al grupo. Cuenta lo que entrenaste desde el 30 nov.");
});
