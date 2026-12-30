import { expect, it } from "vitest";
import { orOffline } from "./offline";

it("sin red devuelve un error para mostrar; con respuesta, la respuesta", async () => {
  expect(await orOffline(Promise.reject(new TypeError("Failed to fetch")))).toEqual({ ok: false, error: "No pudimos conectarnos. Probá de nuevo." });
  expect(await orOffline(Promise.resolve({ ok: true, data: 1 }))).toEqual({ ok: true, data: 1 });
});
