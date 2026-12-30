import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { FIXED_COLORS } from "./fixed-colors";

it("los colores fijos de correos y PDF son los tokens de la app", () => {
  const css = readFileSync("app/globals.css", "utf8");
  for (const [token, value] of Object.entries(FIXED_COLORS)) expect(css, token).toContain(`--color-${token}: ${value};`);
});
