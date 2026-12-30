import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { inviteProblem, knownInviteProblem } from "./invite-problem";

const MESSAGES = [
  "La invitación no es válida o ya venció.",
  "Esta invitación no es para vos.",
  "El grupo ya no existe.",
  "La invitación ya no es válida: pedile una nueva a un admin del grupo.",
  "Te sacaron del grupo después de esta invitación: pedile una nueva a un admin.",
  "El código no es válido o ya venció.",
  "Un admin te sacó de este grupo. Pedile que te invite de nuevo.",
];

describe("inviteProblem", () => {
  it("cada mensaje del servidor tiene su explicación, y el servidor los sigue usando", () => {
    const server = readFileSync("src/server/groups/membership.ts", "utf8");
    for (const m of MESSAGES) {
      expect(server).toContain(m);
      expect(knownInviteProblem(m)).toEqual(inviteProblem(m));
      expect(inviteProblem(m).title.endsWith(".")).toBe(false);
    }
    expect(new Set(MESSAGES.map((m) => inviteProblem(m).title)).size).toBe(MESSAGES.length);
  });
  it("un fallo pasajero no es un problema de la invitación", () => {
    for (const m of ["Algo salió mal. Probá de nuevo.", "Tenés que iniciar sesión."]) expect(knownInviteProblem(m)).toBeNull();
  });
  it("un mensaje nuevo se muestra tal cual", () => {
    expect(inviteProblem("Algo distinto.")).toEqual({ title: "Algo distinto", text: "Pedile una nueva a quien te invitó." });
  });
});
