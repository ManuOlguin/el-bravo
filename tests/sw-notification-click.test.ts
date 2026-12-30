import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

const ORIGIN = "https://bravo.test";

/** Corre `public/sw.js` con un `self` de mentira y toca una notificación. */
async function click(data: object, open: string[]) {
  const handlers: Record<string, (e: unknown) => void> = {};
  const windows = open.map((path) => ({ url: ORIGIN + path, focus: vi.fn(async () => undefined), navigate: vi.fn(async () => undefined) }));
  const openWindow = vi.fn(async () => undefined);
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (name: string, fn: (e: unknown) => void) => void (handlers[name] = fn),
    clients: { matchAll: async () => windows, openWindow },
  };
  new Function("self", readFileSync("public/sw.js", "utf8"))(self);
  let done: Promise<unknown> = Promise.resolve();
  handlers.notificationclick({ notification: { data, close() {} }, waitUntil: (p: Promise<unknown>) => (done = p) });
  await done;
  return { windows, openWindow };
}

describe("tocar una notificación", () => {
  const rest = { href: "/routines/r1/live", focusOnly: true };
  it("fin del descanso con el entrenamiento abierto: lo trae adelante sin recargarlo", async () => {
    const { windows, openWindow } = await click(rest, ["/home", "/routines/r1/live"]);
    expect(windows[1].focus).toHaveBeenCalledTimes(1);
    for (const w of windows) expect(w.navigate).not.toHaveBeenCalled();
    expect(windows[0].focus).not.toHaveBeenCalled();
    expect(openWindow).not.toHaveBeenCalled();
  });
  it("con la app en otra pantalla va al entrenamiento; cerrada, la abre ahí", async () => {
    expect((await click(rest, ["/home"])).windows[0].navigate).toHaveBeenCalledWith(`${ORIGIN}/routines/r1/live`);
    expect((await click(rest, [])).openWindow).toHaveBeenCalledWith(`${ORIGIN}/routines/r1/live`);
  });
  it("las demás recargan aunque ya estén en esa pantalla, para traer lo nuevo", async () => {
    expect((await click({ href: "/notifications" }, ["/notifications"])).windows[0].navigate).toHaveBeenCalledTimes(1);
  });
});
