import { describe, expect, it } from "vitest";
import { activeMs, addPause, cleanPauses, closePause, isPaused, mergePauses, openPause, pausedMs, samePauses, type Pause } from "./pause";

const MIN = 60_000;
const START = Date.UTC(2026, 11, 29, 21, 0);
const at = (min: number) => START + min * MIN;
const p = (from: number, to: number | null): Pause => ({ atMs: at(from), resumedAtMs: to === null ? null : at(to) });

describe("pausedMs", () => {
  it("sin pausas no descuenta nada", () => expect(pausedMs([], START, at(50))).toBe(0));
  it("suma las pausas cerradas", () => expect(pausedMs([p(10, 15), p(30, 40)], START, at(50))).toBe(15 * MIN));
  it("la pausa abierta cuenta hasta el momento por el que se pregunta", () => expect(pausedMs([p(10, 15), p(40, null)], START, at(48))).toBe(13 * MIN));
  it("una pausa que sigue después del fin elegido se corta ahí", () => expect(pausedMs([p(40, 55)], START, at(45))).toBe(5 * MIN));
  it("una pausa que empieza después del fin elegido no cuenta", () => expect(pausedMs([p(50, null)], START, at(45))).toBe(0));
  it("dos pausas encimadas (dos pestañas) no se cuentan dos veces", () => expect(pausedMs([p(10, 20), p(15, 25)], START, at(50))).toBe(15 * MIN));
});

describe("activeMs", () => {
  it("63 minutos de reloj con 15 en pausa son 48 entrenados", () => expect(activeMs(START, [p(20, 35)], at(63))).toBe(48 * MIN));
  it("nunca es negativo", () => expect(activeMs(START, [p(0, null)], at(30))).toBe(0));
});

describe("pausar y reanudar", () => {
  it("pausar abre una pausa; pausar de nuevo no hace nada", () => {
    const once = addPause([], at(10));
    expect(once).toEqual([p(10, null)]);
    expect(addPause(once, at(12))).toBe(once);
    expect(isPaused({ pauses: once })).toBe(true);
    expect(openPause(once)).toEqual(p(10, null));
  });
  it("reanudar la cierra; reanudar sin pausa no hace nada", () => {
    const closed = closePause([p(10, null)], at(16));
    expect(closed).toEqual([p(10, 16)]);
    expect(closePause(closed, at(20))).toBe(closed);
    expect(isPaused({ pauses: closed })).toBe(false);
    expect(isPaused({})).toBe(false);
  });
  it("con el reloj del teléfono atrasado en el medio, la pausa no se pierde al guardar y volver a leer", () => {
    const again = addPause([p(30, 40)], at(5));
    expect(isPaused({ pauses: cleanPauses(again) })).toBe(true);
    expect(pausedMs(again, START, at(5))).toBe(0);
    expect(closePause(again, at(6)).at(-1)?.resumedAtMs).toBe(again[1].atMs);
  });
});

describe("cleanPauses: lo guardado puede ser viejo o estar roto", () => {
  it("sin el campo, lista vacía", () => expect(cleanPauses(undefined)).toEqual([]));
  it("descarta lo que no es una pausa y ordena", () =>
    expect(cleanPauses([p(30, 40), null, { atMs: "x" }, { atMs: at(5), resumedAtMs: at(2) }, p(10, 15)])).toEqual([p(10, 15), p(30, 40)]));
  it("solo la última puede estar abierta", () => expect(cleanPauses([p(10, null), p(30, null)])).toEqual([p(30, null)]));
});

describe("mergePauses: lo que pausó o reanudó otra pestaña", () => {
  it("suma la pausa que no conocía", () => expect(mergePauses([p(10, 15)], [p(10, 15), p(30, null)])).toEqual([p(10, 15), p(30, null)]));
  it("cerrada le gana a abierta", () => expect(mergePauses([p(30, null)], [p(30, 36)])).toEqual([p(30, 36)]));
  it("no reabre una que acá ya se cerró", () => expect(mergePauses([p(30, 36)], [p(30, null)])).toEqual([p(30, 36)]));
  it("si las dos pestañas la cerraron, las dos llegan a lo mismo", () => {
    expect(mergePauses([p(30, 36)], [p(30, 37)])).toEqual([p(30, 36)]);
    expect(mergePauses([p(30, 37)], [p(30, 36)])).toEqual([p(30, 36)]);
  });
  it("unir lo mismo no cambia nada", () => expect(samePauses(mergePauses([p(10, 15)], [p(10, 15)]), [p(10, 15)])).toBe(true));
});
