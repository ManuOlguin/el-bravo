import { describe, expect, it } from "vitest";
import { readFailure } from "./read-failure";

describe("por qué no se pudo leer", () => {
  const cut = new Error("An unexpected response was received from the server.");

  it("sin conexión no le echa la culpa a la IA ni a los archivos", () => {
    for (const kind of ["text", "files"] as const) {
      // Chrome, Safari y Firefox: los tres tiran un TypeError si el pedido no salió.
      for (const [error, online] of [[new TypeError("Failed to fetch"), true], [new TypeError("Load failed"), true], [cut, false]] as const) {
        expect(readFailure(kind, error, online).reason).toBe("No pudimos conectarnos.");
      }
    }
  });
  it("con respuesta del servidor cortada", () => {
    expect(readFailure("text", cut, true).reason).toBe("La IA tardó demasiado.");
    expect(readFailure("files", cut, true).reason).toBe("No pudimos leer los archivos.");
  });
});
