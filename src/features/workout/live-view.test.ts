import { describe, expect, it } from "vitest";
import { bannerText, centerText, liveView, pickLive, type LiveFound } from "./live-view";
import { newDraft, type SetDraft, type WorkoutDraft } from "./state";

const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 29, 20);
const set = (doneAt: number | null, i: number): SetDraft => ({
  key: `s${i}`, kind: "normal", reps: 10, durationSeconds: null, weightKg: 40, drops: [], restSeconds: null,
  completed: doneAt !== null, completedAt: doneAt, routineSetId: null,
});
/** `sets`: hace cuántos minutos se tildó cada una (`null`: sin tildar). */
const draft = (name: string, sets: (number | null)[], startAgo: number, pausedAgo: number | null = null): WorkoutDraft => ({
  ...newDraft("live", { localDate: "2026-12-29", localTime: "17:00" }),
  routineName: name,
  startedAtMs: NOW - startAgo * MIN,
  pauses: pausedAgo === null ? [] : [{ atMs: NOW - pausedAgo * MIN, resumedAtMs: null }],
  exercises: [{
    key: "e", notes: "", baseNotes: null, routineExerciseId: null, restSeconds: null,
    exercise: { id: "x", name: "X", nameEn: null, measureType: "reps", equipment: "barbell", tracksWeight: true, primaryGroupKey: "chest", mediaUrl: null },
    sets: sets.map((ago, i) => set(ago === null ? null : NOW - ago * MIN, i)),
  }],
});
const found = (id: string, d: WorkoutDraft, savedAt = 1): LiveFound => ({ routineId: id, draft: d, savedAt });
const view = (d: WorkoutDraft, rest: Parameters<typeof liveView>[1] = null, id = "r1") => liveView(found(id, d), rest, NOW);

describe("pickLive", () => {
  it("sin nada guardado, null", () => expect(pickLive([], NOW)).toBeNull());
  it("el guardado más tarde gana; uno viejo y sin series no cuenta", () => {
    const old = found("a", { ...draft("Piernas", [null], 48 * 60), routineId: "a" }, 9);
    const b = found("b", draft("Empuje", [2, null], 12), 2);
    const c = found("c", draft("Tirón", [5, null], 30), 1);
    expect(pickLive([old, c, b], NOW)).toBe(b);
  });
  it("uno sin ejercicios no está en curso", () => {
    const empty = found("blank", { ...draft("", [], 5), exercises: [] }, 9);
    expect(pickLive([empty], NOW)).toBeNull();
  });
  it("uno en blanco con ejercicios sigue en curso pasada la hora, aunque no haya tildado nada", () => {
    const blank = found("blank", draft("", [null, null], 61));
    expect(pickLive([blank], NOW)).toBe(blank);
  });
});

it("una lista en blanco de hace días, sin nada tildado, no lleva horas entrenando ni parece olvidada", () => {
  const v = view(draft("", [null, null], 336 * 60, 300 * 60), null, "blank");
  expect(v).toMatchObject({ state: "work", paused: false, elapsedS: 0, idleMin: 0 });
  expect(bannerText(v, true)).toEqual({ title: "Entrenando", line: "0:00 · 0 de 2 series" });
});

describe("entrenando", () => {
  const v = view(draft("Empuje", [2, null, null], 12));
  it("dice dónde está, cuánto va y cuántas series", () =>
    expect(v).toMatchObject({ id: "r1", href: "/routines/r1/live", name: "Empuje", setsDone: 1, setsTotal: 3, state: "work", paused: false, elapsedS: 720, pausedForS: null, rest: null }));
  it("con barra el aviso no dice el tiempo; sin barra, sí", () => {
    expect(bannerText(v, false)).toEqual({ title: "Entrenando · Empuje", line: "1 de 3 series" });
    expect(bannerText(v, true)).toEqual({ title: "Entrenando · Empuje", line: "12:00 · 1 de 3 series" });
  });
  it("el botón del medio muestra el tiempo", () => expect(centerText(v)).toEqual({ time: "12:00", label: "Seguir", name: "Seguir entrenando Empuje", progress: null }));
  it("una sola serie se dice en singular", () => expect(bannerText(view(draft("Empuje", [2], 12)), false).line).toBe("1 de 1 serie"));
});

describe("descansando", () => {
  const v = view(draft("Empuje", [1, null, null], 12), { id: 1, startMs: NOW - 45_000, totalS: 90 });
  it("es un estado aparte, con lo que falta", () => expect(v).toMatchObject({ state: "rest", rest: { leftS: 45, totalS: 90 } }));
  it("el aviso lo dice", () => {
    expect(bannerText(v, false).line).toBe("Descansando · 1 de 3 series");
    expect(bannerText(v, true).line).toBe("12:00 · descanso 0:45");
  });
  it("el botón del medio cuenta para atrás, con la barrita", () => expect(centerText(v)).toEqual({ time: "0:45", label: "Descanso", name: "Seguir entrenando Empuje, en descanso", progress: 0.5 }));
  it("un descanso que ya terminó no cuenta", () => expect(view(draft("Empuje", [2, null], 12), { id: 1, startMs: NOW - 100_000, totalS: 90 }).state).toBe("work"));
});

describe("en pausa", () => {
  const v = view(draft("Empuje", [8, null, null], 18, 6));
  it("el reloj queda en lo entrenado y dice hace cuánto", () => expect(v).toMatchObject({ state: "paused", paused: true, elapsedS: 720, pausedForS: 360 }));
  it("el aviso dice que no cuenta", () => {
    expect(bannerText(v, false)).toEqual({ title: "Empuje en pausa", line: "Hace 6 min · no cuenta" });
    expect(bannerText(v, true)).toEqual({ title: "Empuje en pausa", line: "12:00 · frenado hace 6 min" });
  });
  it("recién pausado", () => expect(bannerText(view(draft("Empuje", [8, null], 18, 0.5)), false).line).toBe("Recién · no cuenta"));
  it("el botón del medio", () => expect(centerText(v)).toMatchObject({ time: "12:00", label: "En pausa", name: "Empuje en pausa. Abrir" }));
  it("con un descanso frenado sigue siendo pausa", () => expect(view(draft("Empuje", [8, null], 18, 6), { id: 1, startMs: 0, totalS: 90, frozenLeftS: 45 }).state).toBe("paused"));
});

describe("olvidado", () => {
  const v = view(draft("Empuje", [70, null, null], 112));
  it("más de una hora sin series", () => expect(v).toMatchObject({ state: "stale", idleMin: 70, elapsedS: 112 * 60 }));
  it("el aviso pregunta", () => expect(bannerText(v, false)).toEqual({ title: "¿Terminaste Empuje?", line: "Sin series hace 1 h 10 min" }));
  it("el botón del medio también", () => expect(centerText(v)).toMatchObject({ time: "1:52:00", label: "¿Seguís?", name: "¿Seguís con Empuje? Abrir" }));
  it("la pausa no frena esa cuenta: olvidado le gana a en pausa", () => expect(view(draft("Empuje", [70, null], 112, 65))).toMatchObject({ state: "stale", paused: true }));
});

describe("en blanco: no hay nombre", () => {
  it("va a su pantalla y los textos no nombran nada", () => {
    const work = view(draft("", [2, null], 12), null, "blank");
    expect(work).toMatchObject({ href: "/workout/live", name: null });
    expect(bannerText(work, false).title).toBe("Entrenando");
    expect(centerText(work).name).toBe("Seguir entrenando");
    expect(bannerText(view(draft("", [8, null], 18, 6), null, "blank"), false).title).toBe("Entrenamiento en pausa");
    expect(bannerText(view(draft("", [70, null], 112), null, "blank"), false).title).toBe("¿Terminaste de entrenar?");
  });
});
