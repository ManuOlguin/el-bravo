import { expect, it } from "vitest";
import { firstName, gapLine, mutualLine, relationLine, trainedTime } from "./labels";

it("firstName", () => {
  expect(firstName("Flor Méndez")).toBe("Flor");
  expect(firstName("Usuario")).toBe("Usuario");
});

it("gapLine", () => {
  expect(gapLine(300, 312)).toBe("Te lleva 12 puntos");
  expect(gapLine(301, 300)).toBe("Le llevás 1 punto");
  expect(gapLine(300, 300)).toBe("Van iguales");
  expect(gapLine(300, null)).toBeNull();
});

it("relationLine", () => {
  expect(relationLine({ isFollowing: true, followsMe: true })).toBe("Se siguen");
  expect(relationLine({ isFollowing: false, followsMe: true })).toBe("Te sigue");
  expect(relationLine({ isFollowing: true, followsMe: false })).toBeNull();
});

it("mutualLine: nombres de pila, hasta dos, y cuántos más", () => {
  expect(mutualLine({ count: 0, names: [] })).toBeNull();
  expect(mutualLine({ count: 1, names: ["Sofi Ruiz"] })).toBe("Sofi");
  expect(mutualLine({ count: 2, names: ["Sofi Ruiz", "Tomi"] })).toBe("Sofi y Tomi");
  expect(mutualLine({ count: 3, names: ["Sofi", "Tomi", "Lu"] })).toBe("Sofi, Tomi y 1 más");
  expect(mutualLine({ count: 6, names: ["Sofi", "Tomi", "Lu"] })).toBe("Sofi, Tomi y 4 más");
});

it("trainedTime: minutos; hasta diez horas, con sus minutos; después, las horas completas (nunca para arriba)", () => {
  expect(trainedTime(0)).toBe("0\u00a0min");
  expect(trainedTime(45)).toBe("45\u00a0min");
  expect(trainedTime(60)).toBe("1\u00a0h");
  expect(trainedTime(90)).toBe("1\u00a0h 30\u00a0min");
  expect(trainedTime(599)).toBe("9\u00a0h 59\u00a0min");
  expect(trainedTime(600)).toBe("10\u00a0h");
  // 66 h 34 min no son 67.
  expect(trainedTime(3994)).toBe("66\u00a0h");
  expect(trainedTime(13260)).toBe("221\u00a0h");
  expect(trainedTime(72000)).toBe("1.200\u00a0h");
});
