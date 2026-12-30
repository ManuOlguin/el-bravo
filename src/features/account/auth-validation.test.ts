import { expect, it } from "vitest";
import { RESET_ERRORS } from "@/src/server/account/reset-errors";
import { resetLinkProblem, validateLogin, validatePasswordChange, validateRegister } from "./auth-validation";

it("validateLogin", () => {
  expect(validateLogin({ email: "", password: "" })).toEqual({ email: "Poné tu email.", password: "Poné tu contraseña." });
  expect(validateLogin({ email: "vale@", password: "x" })).toEqual({ email: "Revisá el email." });
  expect(validateLogin({ email: " vale@ejemplo.com ", password: "x" })).toEqual({});
});

it("validateRegister", () => {
  expect(validateRegister({ name: " ", email: "vale@ejemplo.com", password: "1234" })).toEqual({ name: "Poné cómo te llamás.", password: "Tiene que tener 8 caracteres o más." });
  expect(validateRegister({ name: "Vale", email: "vale@ejemplo.com", password: "entreno-hoy" })).toEqual({});
});

it("validatePasswordChange", () => {
  expect(validatePasswordChange({ current: "", next: "corta" })).toEqual({ current: "Escribí la que usás ahora.", next: "Tiene que tener 8 caracteres o más." });
  expect(validatePasswordChange({ current: "entreno-viejo", next: "entreno-viejo" })).toEqual({ next: "Tiene que ser distinta de la actual." });
  expect(validatePasswordChange({ current: "entreno-viejo", next: "entreno-nuevo" })).toEqual({});
});

it("resetLinkProblem reconoce los tres motivos del servidor", () => {
  for (const reason of ["invalid", "used", "expired"] as const) expect(resetLinkProblem(RESET_ERRORS[reason])).toBe(reason);
  expect(resetLinkProblem("Algo salió mal. Probá de nuevo.")).toBeNull();
});
