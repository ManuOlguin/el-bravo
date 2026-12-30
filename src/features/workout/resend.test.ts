import { expect, it } from "vitest";
import type { ActivityInput } from "@/src/schemas/workout";
import { mustUpdate } from "./resend";

const input = (durationMinutes: number) => ({ clientRequestId: "x", durationMinutes }) as ActivityInput;

it("si el servidor ya lo tenía, se actualiza salvo que se haya mandado siempre lo mismo", () => {
  expect(mustUpdate(false, [], input(30))).toBe(false);
  // "Reintentar" manda lo mismo: ya está guardado tal cual.
  expect(mustUpdate(true, [input(30)], input(30))).toBe(false);
  // "Volver a editar", algo más, y guardar.
  expect(mustUpdate(true, [input(30)], input(45))).toBe(true);
  // No se sabe cuál de los dos llegó.
  expect(mustUpdate(true, [input(30), input(45)], input(45))).toBe(true);
  // Se cerró la app en el medio: no hay con qué comparar.
  expect(mustUpdate(true, [], input(30))).toBe(true);
});
