import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { armRest, dropRest, primeRestAudio, setRestSound } from "./rest-alerts";
import { freezeRest } from "./rest-timer";

const T0 = 1_800_000_000_000;
const KEY = "rest-timer:workout-draft:live:r1";
const HREF = "/routines/r1/live";
let seq = 0;
/** Un descanso nuevo de 90 s que empieza ahora. */
const rest = (totalS = 90) => ({ id: ++seq, startMs: Date.now(), totalS });

let visibility: "visible" | "hidden";
let permission: NotificationPermission;
const vibrate = vi.fn();
const showNotification = vi.fn(async () => undefined);
/** Cada pitido: cuándo arranca y cuándo termina, en el reloj del audio. */
let beeps: { start: number; stop: number }[];
let audioOffsetS: number; // cuánto atrasa el reloj del audio (el sistema lo suspendió)

class FakeAudio {
  state = "running";
  destination = {};
  born = Date.now();
  get currentTime() {
    return (Date.now() - this.born) / 1000 - audioOffsetS;
  }
  resume = async () => undefined;
  createGain = () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect: (x: unknown) => x });
  createOscillator = () => {
    const beep = { start: Infinity, stop: Infinity };
    beeps.push(beep);
    return {
      frequency: { value: 0 },
      connect: (x: unknown) => x,
      start: (t: number) => void (beep.start = t),
      stop: (t?: number) => void (beep.stop = Math.min(beep.stop, t ?? this.currentTime)),
    };
  };
}
/** Los que suenan enteros: no se cortaron antes de empezar ni a la mitad. */
const heard = () => beeps.filter((b) => b.stop - b.start > 0.15).length;

beforeEach(() => {
  vi.useFakeTimers({ now: T0 });
  visibility = "visible";
  permission = "granted";
  beeps = [];
  audioOffsetS = 0;
  vibrate.mockClear();
  showNotification.mockClear();
  const store = new Map<string, string>();
  const Notification = {
    get permission() {
      return permission;
    },
  };
  vi.stubGlobal("window", {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    AudioContext: FakeAudio,
    Notification,
  });
  vi.stubGlobal("Notification", Notification);
  vi.stubGlobal("document", {
    get visibilityState() {
      return visibility;
    },
  });
  vi.stubGlobal("navigator", { vibrate, serviceWorker: { getRegistration: async () => ({ showNotification }) } });
  primeRestAudio();
});
afterEach(() => {
  dropRest();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("fin del descanso con la app a la vista", () => {
  it("suena y vibra, sin notificación", async () => {
    armRest(KEY, rest(), HREF);
    await vi.advanceTimersByTimeAsync(89_000);
    expect(vibrate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(heard()).toBe(3);
    expect(showNotification).not.toHaveBeenCalled();
  });

  it("la pantalla limpia el descanso apenas llega a cero: los pitidos no se cortan y no avisa dos veces", async () => {
    armRest(KEY, rest(), HREF);
    vi.setSystemTime(T0 + 90_050); // el reloj de la pantalla le ganó al `setTimeout`
    armRest(KEY, null, HREF);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(heard()).toBe(3);
  });

  it("con el sonido apagado solo vibra", async () => {
    setRestSound(false);
    armRest(KEY, rest(), HREF);
    await vi.advanceTimersByTimeAsync(90_000);
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(beeps).toHaveLength(0);
  });

  it("si el sistema suspendió el audio, lo atrasado no suena tarde: suena ahora", async () => {
    armRest(KEY, rest(), HREF);
    audioOffsetS = 60;
    await vi.advanceTimersByTimeAsync(90_000);
    expect(beeps).toHaveLength(6);
    expect(heard()).toBe(3);
  });

  it("volver a armar el mismo descanso no duplica nada", async () => {
    const r = rest();
    armRest(KEY, r, HREF);
    armRest(KEY, { ...r }, HREF);
    await vi.advanceTimersByTimeAsync(90_000);
    expect(beeps).toHaveLength(3);
    armRest(KEY, { ...r }, HREF); // se vuelve a entrar al entrenamiento enseguida
    expect(vibrate).toHaveBeenCalledTimes(1);
  });
});

describe("fin del descanso con la app en segundo plano", () => {
  it("con permiso, el service worker muestra la notificación, que lleva al entrenamiento", async () => {
    armRest(KEY, rest(), HREF);
    visibility = "hidden";
    await vi.advanceTimersByTimeAsync(90_000);
    expect(showNotification).toHaveBeenCalledTimes(1);
    expect(showNotification).toHaveBeenCalledWith(
      "¡A la próxima serie!",
      expect.objectContaining({ tag: "rest-timer", renotify: true, vibrate: [200, 100, 200], data: { href: HREF, focusOnly: true } })
    );
    expect(vibrate).not.toHaveBeenCalled(); // la página oculta no puede: vibra la notificación
  });

  it("aunque la pantalla limpie el descanso primero, la notificación sale", async () => {
    armRest(KEY, rest(), HREF);
    visibility = "hidden";
    vi.setSystemTime(T0 + 90_400);
    armRest(KEY, null, HREF);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(showNotification).toHaveBeenCalledTimes(1);
  });

  it("sin permiso no hace nada raro", async () => {
    permission = "denied";
    armRest(KEY, rest(), HREF);
    visibility = "hidden";
    await vi.advanceTimersByTimeAsync(90_000);
    expect(showNotification).not.toHaveBeenCalled();
  });
});

describe("lo que cancela el aviso", () => {
  const silent = async () => {
    await vi.advanceTimersByTimeAsync(200_000);
    expect(vibrate).not.toHaveBeenCalled();
    expect(heard()).toBe(0);
  };
  it("saltarlo", async () => {
    armRest(KEY, rest(), HREF);
    await vi.advanceTimersByTimeAsync(10_000);
    armRest(KEY, null, HREF);
    await silent();
  });
  it("pausar el entrenamiento", async () => {
    const r = rest();
    armRest(KEY, r, HREF);
    await vi.advanceTimersByTimeAsync(10_000);
    armRest(KEY, freezeRest(r, Date.now()), HREF);
    await silent();
  });
  it("cerrar el entrenamiento, pero no el de otra clave", async () => {
    armRest(KEY, rest(), HREF);
    dropRest("rest-timer:workout-draft:live:otra");
    armRest("rest-timer:workout-draft:live:otra", null, HREF);
    await vi.advanceTimersByTimeAsync(1_000);
    dropRest(KEY);
    await silent();
  });
  it("+15 lo corre: avisa una sola vez, a la hora nueva", async () => {
    const r = rest();
    armRest(KEY, r, HREF);
    armRest(KEY, { ...r, totalS: 105 }, HREF);
    await vi.advanceTimersByTimeAsync(104_000);
    expect(vibrate).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(heard()).toBe(3);
  });
});
