import { expect, it } from "vitest";
import { isBestStreak, statsHeadline, type HeadlineInput } from "./headline";

const base: HeadlineInput = { goal: 3, weeks: 14, streak: 13, sinceMet: 0, activeStreak: 14, best: 13, trend: "lifting" };

it("responde según la racha y las marcas", () => {
  expect(statsHeadline(base)).toEqual({ title: "Venís mejorando", detail: "No aflojás, y cada vez levantás más." });
  expect(statsHeadline({ ...base, trend: "running" }).detail).toBe("Cumplís seguido, y cada vez corrés más.");
  expect(statsHeadline({ ...base, trend: "reps" })).toEqual({ title: "Venís mejorando", detail: "No aflojás, y cada vez hacés más repeticiones." });
  expect(statsHeadline({ ...base, trend: "same" }).title).toBe("Seguís firme");
  expect(statsHeadline({ ...base, weeks: 1 })).toEqual({ title: "Arrancaste bien", detail: "Es tu primera semana." });
});

it("con la racha en cero distingue a quien viene de quien aflojó", () => {
  expect(statsHeadline({ ...base, streak: 0, activeStreak: 5, sinceMet: 5 })).toEqual({ title: "Seguís viniendo", detail: "Todavía no llegás a tus 3 días por semana." });
  expect(statsHeadline({ ...base, streak: 0, activeStreak: 0, sinceMet: 2 })).toEqual({ title: "Aflojaste", detail: "Hace dos semanas que no llegás a tus 3 días." });
  expect(statsHeadline({ ...base, streak: 0, activeStreak: 1, sinceMet: 1 }).detail).toBe("La semana pasada no llegaste a tus 3 días.");
  expect(statsHeadline({ ...base, goal: 1, streak: 0, activeStreak: 0, sinceMet: 12 }).detail).toBe("Hace 12 semanas que no llegás a tu día.");
});

it("si el objetivo cambió, no mide las semanas pasadas con el número de ahora", () => {
  const changed = { ...base, goalChanged: true, streak: 0 };
  expect(statsHeadline({ ...changed, activeStreak: 1, sinceMet: 1 }).detail).toBe("La semana pasada no llegaste a tu objetivo.");
  expect(statsHeadline({ ...changed, activeStreak: 0, sinceMet: 2 }).detail).toBe("Hace dos semanas que no llegás a tu objetivo.");
  expect(statsHeadline({ ...changed, activeStreak: 5, sinceMet: 5 }).detail).toBe("Todavía no llegás a tu objetivo de la semana.");
});

it("a quien nunca llegó no le dice que aflojó", () => {
  const never = { ...base, streak: 0, best: 0, activeStreak: 0, sinceMet: 4 };
  expect(statsHeadline(never)).toEqual({ title: "Todo por delante", detail: "Tu objetivo es de 3 días por semana. Con la primera que cumplas arranca tu racha." });
  expect(statsHeadline({ ...never, goal: 1, sinceMet: 1 }).detail).toBe("Tu objetivo es de 1 día por semana. Con la primera que cumplas arranca tu racha.");
  expect(statsHeadline({ ...never, activeStreak: 3 }).title).toBe("Seguís viniendo");
});

it("isBestStreak: solo con una racha viva que iguala o pasa a la mejor", () => {
  expect(isBestStreak(13, 13)).toBe(true);
  expect(isBestStreak(2, 5)).toBe(false);
  expect(isBestStreak(0, 0)).toBe(false);
});

it("si la única semana que terminó no cuenta, no dice que aflojó", () => {
  expect(statsHeadline({ ...base, weeks: 2, streak: 0, activeStreak: 1, sinceMet: 0, best: 0 }).title).toBe("Todo por delante");
  expect(statsHeadline({ ...base, weeks: 5, streak: 0, activeStreak: 1, sinceMet: 0, best: 2 }).title).toBe("Todo por delante");
});
