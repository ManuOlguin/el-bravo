import { describe, expect, it } from "vitest";
import { DELETED_EMAIL_DOMAIN, emailSchema } from "./schemas";

/** Todo lo que escriba `User.email` tiene que pasar por acá: hoy es el alta; el cambio de correo no existe todavía. */
describe("emailSchema", () => {
  it("rechaza el dominio de las cuentas borradas, sin distinguir mayúsculas", () => {
    for (const email of [`deleted+abc@${DELETED_EMAIL_DOMAIN}`, "Deleted+abc@ELBRAVO.invalid", "  x@elbravo.INVALID "]) {
      const r = emailSchema.safeParse(email);
      expect(r.success).toBe(false);
      expect(r.error?.issues.map((i) => i.message)).toEqual(["Ingresá un email válido."]);
    }
  });

  it("acepta los que solo se parecen", () => {
    expect(emailSchema.parse(" Ana@ElBravo.com ")).toBe("ana@elbravo.com");
    expect(emailSchema.parse("deleted+abc@gmail.com")).toBe("deleted+abc@gmail.com");
    expect(emailSchema.parse("ana@otroelbravo.invalid.com")).toBe("ana@otroelbravo.invalid.com");
  });
});
