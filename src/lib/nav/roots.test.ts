import { beforeEach, describe, expect, it, vi } from "vitest";
import { createNavHistory, type NavWindow } from "./history";

/** Un historial de mentira que arranca en `path`. `go` es asíncrono, como en el navegador. */
function browser(path: string, activated = false) {
  const href = (url: string | URL | null | undefined, base: string) => (url == null ? base : new URL(url, base).href);
  const stack = [{ url: `http://app.test${path}`, state: { __NA: true, page: path } as unknown, scroll: "auto" }];
  let at = 0;
  const pops: Array<(e: PopStateEvent) => void> = [];
  const gestures: Array<(e: Event) => void> = [];
  /** Las pantallas que Next se entera de que hay que mostrar. */
  const next = vi.fn();
  const open = vi.fn();
  const go = (delta: number) =>
    void setTimeout(() => {
      if (!stack[at + delta]) return;
      at += delta;
      let stopped = false;
      const e = { state: stack[at].state, stopImmediatePropagation: () => (stopped = true) } as unknown as PopStateEvent;
      pops.forEach((fn) => fn(e));
      if (!stopped) next(new URL(stack[at].url).pathname);
    }, 5);
  const win = {
    history: {
      get state() {
        return stack[at].state;
      },
      pushState(state: unknown, _: string, url?: string) {
        stack.splice(at + 1);
        stack.push({ url: href(url, stack[at].url), state, scroll: stack[at].scroll });
        at++;
      },
      replaceState(state: unknown, _: string, url?: string) {
        stack[at] = { ...stack[at], url: href(url, stack[at].url), state };
      },
      get scrollRestoration() {
        return stack[at].scroll;
      },
      set scrollRestoration(v: string) {
        stack[at].scroll = v;
      },
      go,
    },
    location: {
      get href() {
        return stack[at].url;
      },
    },
    addEventListener: (type: string, fn: (e: Event) => void) => void (type === "popstate" ? pops : gestures).push(fn as never),
    navigator: { userActivation: { hasBeenActive: activated } },
  } as unknown as NavWindow;
  const nav = createNavHistory(win);
  nav.setRoots({ home: "/home", tabs: ["/groups", "/stats", "/profile"], open });
  const settle = () => vi.advanceTimersByTimeAsync(300);
  return {
    nav,
    next,
    open,
    settle,
    urls: () => stack.map((e) => e.url.replace("http://app.test", "")),
    here: () => stack[at].url.replace("http://app.test", ""),
    depth: () => at,
    state: () => stack[at].state as Record<string, unknown>,
    tap: () => gestures.forEach((fn) => fn({ type: "pointerup" } as Event)),
    /** Como navega la app: un toque y, al rato, Next cambia el historial. */
    async push(url: string) {
      this.tap();
      win.history.pushState({ __NA: true, page: url }, "", url);
      await settle();
    },
    async replace(url: string) {
      this.tap();
      win.history.replaceState({ __NA: true, page: url }, "", url);
      await settle();
    },
    raw: win.history,
    async back() {
      go(-1);
      await settle();
    },
  };
}

beforeEach(() => {
  vi.useFakeTimers();
});

describe("atrás desde una pestaña lleva a Inicio", () => {
  it("Inicio → Grupos → Stats → Perfil: un atrás es Inicio, y no queda nada antes", async () => {
    const b = browser("/home");
    await b.push("/groups");
    await b.replace("/stats");
    await b.replace("/profile");
    expect(b.urls()).toEqual(["/home", "/profile"]);
    await b.back();
    expect(b.here()).toBe("/home");
    expect(b.depth()).toBe(0);
    expect(b.next).toHaveBeenLastCalledWith("/home");
    expect(b.open).not.toHaveBeenCalled();
  });

  it("volver a Inicio tocando la pestaña no deja la otra debajo", async () => {
    const b = browser("/home");
    for (let i = 0; i < 5; i++) {
      await b.push("/stats");
      await b.replace("/home");
      expect(b.here()).toBe("/home");
      expect(b.depth()).toBe(0);
    }
    expect(b.urls()).toHaveLength(2);
    // Next no se entera del movimiento: la pantalla ya es la que corresponde.
    expect(b.next).not.toHaveBeenCalled();
    expect(b.state()).toMatchObject({ __NA: true, page: "/home" });
  });

  it("una pestaña tocada desde una pantalla interna queda sobre Inicio", async () => {
    const b = browser("/home");
    await b.push("/u/1");
    await b.push("/workout/1");
    await b.push("/stats?dia=2026-12-01#history");
    expect(b.urls()).toEqual(["/home", "/stats?dia=2026-12-01#history"]);
    expect(b.next).not.toHaveBeenCalled();
    await b.back();
    expect(b.here()).toBe("/home");
  });

  it("las pantallas internas siguen volviendo a la anterior", async () => {
    const b = browser("/home");
    await b.push("/groups");
    await b.push("/group/1");
    await b.push("/u/1");
    await b.back();
    expect(b.here()).toBe("/group/1");
    await b.back();
    expect(b.here()).toBe("/groups");
    await b.back();
    expect(b.here()).toBe("/home");
  });

  it("entrando directo a una pestaña, con el primer toque queda Inicio debajo", async () => {
    const b = browser("/stats");
    await b.settle();
    // Sin un toque, el navegador saltearía la entrada: no se agrega.
    expect(b.urls()).toEqual(["/stats"]);
    b.tap();
    await b.settle();
    expect(b.urls()).toEqual(["/home", "/stats"]);
    expect(b.here()).toBe("/stats");
    await b.back();
    // Next no conoce esa entrada: la pantalla se pide.
    expect(b.next).not.toHaveBeenCalled();
    expect(b.open).toHaveBeenCalledExactlyOnceWith("/home");
  });

  it("entrando directo a una pantalla interna, la pestaña que se toca queda sobre Inicio", async () => {
    const b = browser("/u/1");
    await b.push("/stats");
    expect(b.urls()).toEqual(["/home", "/stats"]);
    await b.back();
    expect(b.open).toHaveBeenCalledExactlyOnceWith("/home");
  });

  it("entrando directo a una pantalla interna, Inicio queda primero", async () => {
    const b = browser("/u/1");
    await b.push("/home");
    expect(b.here()).toBe("/home");
    expect(b.depth()).toBe(0);
  });

  it("conserva la pestaña anotada", async () => {
    const b = browser("/home");
    await b.push("/u/1");
    b.tap();
    b.raw.pushState({ __NA: true }, "", "/stats");
    // `useSection` la anota apenas cambia la pantalla, con el historial todavía moviéndose.
    b.nav.setTab("stats");
    await b.settle();
    expect(b.urls()).toEqual(["/home", "/stats"]);
    expect(b.nav.tab()).toBe("stats");
  });

  it("lo que Next cambia mientras el historial se mueve no se pierde", async () => {
    const b = browser("/home");
    await b.push("/u/1");
    b.tap();
    b.raw.pushState({ __NA: true }, "", "/stats");
    await Promise.resolve();
    b.raw.replaceState({ __NA: true, page: "nueva" }, "", "/stats?range=4w");
    b.raw.pushState({ __NA: true, page: "/workout/1" }, "", "/workout/1");
    await b.settle();
    expect(b.urls()).toEqual(["/home", "/stats?range=4w", "/workout/1"]);
    expect(b.here()).toBe("/workout/1");
  });

  it("una hoja en una pestaña: atrás la cierra, y el siguiente va a Inicio", async () => {
    const b = browser("/stats");
    b.tap();
    await b.settle();
    let release = () => {};
    const close = vi.fn(() => release());
    release = b.nav.openSheet(close);
    await b.settle();
    await b.back();
    expect(close).toHaveBeenCalledOnce();
    expect(b.here()).toBe("/stats");
    await b.back();
    expect(b.open).toHaveBeenCalledExactlyOnceWith("/home");
  });
});
