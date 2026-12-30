import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ignoreRelease, LONG_PRESS_MS, longPress, PRESSING_MS } from "./long-press";

describe("longPress", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("se dispara una vez al llegar al tiempo", () => {
    const onLong = vi.fn();
    const press = longPress(onLong);
    press.down(10, 10);
    vi.advanceTimersByTime(LONG_PRESS_MS - 1);
    expect(onLong).not.toHaveBeenCalled();
    expect(press.held()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(onLong).toHaveBeenCalledTimes(1);
    expect(press.held()).toBe(true);
    press.cancel(); // levantar el dedo
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLong).toHaveBeenCalledTimes(1);
  });

  it("un toque corto no lo dispara", () => {
    const onLong = vi.fn();
    const press = longPress(onLong);
    press.down(10, 10);
    vi.advanceTimersByTime(120);
    press.cancel();
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLong).not.toHaveBeenCalled();
    expect(press.held()).toBe(false);
  });

  it("avisa que se está manteniendo recién después de un toque corto, y que terminó al dispararse", () => {
    const calls: string[] = [];
    const press = longPress(
      () => calls.push("largo"),
      (on) => calls.push(on ? "apretando" : "ya no")
    );
    press.down(10, 10);
    vi.advanceTimersByTime(PRESSING_MS - 1);
    expect(calls).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(calls).toEqual(["apretando"]);
    vi.advanceTimersByTime(LONG_PRESS_MS - PRESSING_MS);
    expect(calls).toEqual(["apretando", "ya no", "largo"]);
    press.cancel();
    expect(calls).toHaveLength(3);
  });

  it("levantar o correr el dedo apaga el aviso; un toque corto ni lo prende", () => {
    const pressing = vi.fn();
    const press = longPress(() => {}, pressing);
    press.down(10, 10);
    vi.advanceTimersByTime(PRESSING_MS - 20);
    press.cancel();
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(pressing).not.toHaveBeenCalled();
    press.down(10, 10);
    vi.advanceTimersByTime(PRESSING_MS);
    press.move(10, 40);
    expect(pressing.mock.calls).toEqual([[true], [false]]);
  });

  it("si el dedo se corre más de 10 px (un scroll) se cancela; un temblor, no", () => {
    const onLong = vi.fn();
    const press = longPress(onLong);
    press.down(10, 10);
    press.move(14, 13);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLong).toHaveBeenCalledTimes(1);

    press.down(10, 10);
    press.move(10, 24);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(onLong).toHaveBeenCalledTimes(1);
  });

  it("apoyar de nuevo empieza de cero", () => {
    const press = longPress(() => undefined);
    press.down(0, 0);
    vi.advanceTimersByTime(LONG_PRESS_MS);
    expect(press.held()).toBe(true);
    press.down(0, 0);
    press.cancel();
    expect(press.held()).toBe(false);
  });
});

describe("ignoreRelease", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  /** Una ventana con alguien escuchando después: `send` dice si el evento le llegó. */
  function setup() {
    const win = new EventTarget();
    ignoreRelease(win);
    const later = vi.fn();
    win.addEventListener("click", later);
    const send = (type: string) => {
      later.mockClear();
      const e = new Event(type, { cancelable: true });
      win.dispatchEvent(e);
      return { arrived: later.mock.calls.length > 0, prevented: e.defaultPrevented };
    };
    return send;
  }

  it("se come el clic de soltar, por más que se tarde en soltar, y ninguno más", () => {
    const send = setup();
    vi.advanceTimersByTime(5000);
    send("pointerup");
    expect(send("click")).toEqual({ arrived: false, prevented: true });
    expect(send("click")).toEqual({ arrived: true, prevented: false });
  });

  it("si soltar no trajo clic, un toque nuevo enseguida cuenta", () => {
    const send = setup();
    send("pointerup");
    send("pointerdown");
    send("pointerup");
    expect(send("click").arrived).toBe(true);
  });

  it.each(["pointerup", "pointercancel"])("%s sin clic: al rato vence, y un clic sin toque (el teclado) cuenta", (type) => {
    const send = setup();
    send(type);
    vi.advanceTimersByTime(400);
    expect(send("click").arrived).toBe(true);
  });
});
