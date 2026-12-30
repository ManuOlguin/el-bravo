import { describe, expect, it } from "vitest";
import { hasProfile, personName, toWho } from "./person";

const gone = { id: "x", name: "Flor", photoUrl: "https://x/y.jpg", deletedAt: new Date("2026-12-28T12:00:00Z") };

describe("personName", () => {
  it("el nombre, sin espacios de más", () => expect(personName({ id: "a", name: " Fede Arrieta " })).toBe("Fede Arrieta"));
  it("sin nombre dice Usuario", () => {
    expect(personName({ id: "a", name: null })).toBe("Usuario");
    expect(personName({ id: "a", name: "   " })).toBe("Usuario");
  });
  it("una cuenta eliminada no muestra el nombre aunque todavía esté guardado", () => expect(personName(gone)).toBe("Cuenta eliminada"));
});

describe("hasProfile", () => {
  it("falso solo para una cuenta eliminada", () => {
    expect(hasProfile({ id: "a", name: null })).toBe(true);
    expect(hasProfile({ id: "a", name: "Fede", deletedAt: null })).toBe(true);
    expect(hasProfile(gone)).toBe(false);
  });
});

describe("toWho", () => {
  it.each([
    ["Fede Arrieta", "FA"],
    ["Lucía “Lu” Benítez", "LB"],
    ["Maximiliano Fernández Etcheverry", "MF"],
    ["ñandú", "Ñ"],
    ["🔥", "🔥"],
  ])("iniciales de %s", (name, initials) => expect(toWho({ id: "a", name }).initials).toBe(initials));

  it("marca a quien mira", () => {
    expect(toWho({ id: "a", name: "Fede", photoUrl: "https://x/f.jpg" }, "a")).toEqual({ id: "a", name: "Fede", initials: "F", photoUrl: "https://x/f.jpg", you: true });
    expect(toWho({ id: "a", name: "Fede" }, "b")).toEqual({ id: "a", name: "Fede", initials: "F", photoUrl: null });
  });

  it("una cuenta eliminada va sin foto y sin iniciales", () => {
    expect(toWho(gone)).toEqual({ id: "x", name: "Cuenta eliminada", initials: "", photoUrl: null });
  });
});
