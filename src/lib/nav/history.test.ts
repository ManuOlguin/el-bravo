import { beforeEach, describe, expect, it, vi } from "vitest";
import { createNavHistory, type NavWindow } from "./history";

/**
 * Un historial de mentira: `go` es asíncrono y `scrollRestoration` es de cada entrada, como en el navegador.
 * `activated`: si la persona ya tocó algo desde que cargó; `null`, un navegador que no lo dice.
 */
function fakeWindow(
  entries: Array<{ url: string; state: unknown }> = [{ url: "http://app.test/home", state: { __NA: true } }],
  activated: boolean | null = true
) {
  const stack = entries.map((e) => ({ ...e, scroll: "auto" as ScrollRestoration }));
  let at = stack.length - 1;
  const handlers: Array<(e: PopStateEvent) => void> = [];
  const gestures: Array<(e: Event) => void> = [];
  let pushes = 0;
  const next = vi.fn();
  const resolve = (url?: string | URL | null) => (url == null ? stack[at].url : new URL(url, stack[at].url).href);
  const go = (delta: number) => {
    setTimeout(() => {
      if (!stack[at + delta]) return;
      at += delta;
      let stopped = false;
      const e = { state: stack[at].state, stopImmediatePropagation: () => (stopped = true) } as unknown as PopStateEvent;
      handlers.forEach((fn) => fn(e));
      if (!stopped) next(new URL(stack[at].url).pathname);
    }, 5);
  };
  const win = {
    history: {
      get state() {
        return stack[at].state;
      },
      pushState(state: unknown, _: string, url?: string | URL | null) {
        pushes++;
        const href = resolve(url);
        stack.splice(at + 1);
        stack.push({ url: href, state, scroll: stack[at].scroll });
        at++;
      },
      replaceState(state: unknown, _: string, url?: string | URL | null) {
        stack[at] = { ...stack[at], url: resolve(url), state };
      },
      get scrollRestoration() {
        return stack[at].scroll;
      },
      set scrollRestoration(value) {
        stack[at].scroll = value;
      },
      go,
    },
    navigator: activated === null ? {} : { userActivation: { hasBeenActive: activated, isActive: activated } },
    location: {
      get href() {
        return stack[at].url;
      },
    },
    addEventListener: (type: string, fn: (e: Event) => void) => void (type === "popstate" ? handlers : gestures).push(fn),
  } as unknown as NavWindow;
  return {
    win,
    /** Lo que se entera Next: el camino de cada `popstate` que le llega. */
    next,
    path: () => new URL(stack[at].url).pathname,
    url: () => new URL(stack[at].url).pathname + new URL(stack[at].url).search,
    depth: () => at,
    /** Entradas agregadas en total. Chrome saltea con el botón atrás las que se agregan sin un toque de la persona. */
    pushes: () => pushes,
    tap: () => gestures.forEach((fn) => fn({ type: "pointerup" } as Event)),
    key: (key: string) => gestures.forEach((fn) => fn({ type: "keydown", key } as KeyboardEvent)),
    scrolls: () => stack.map((e) => e.scroll),
    entries: () => stack.map((e) => ({ url: e.url, state: e.state })),
    /** Como navega Next: siempre con su marca. */
    push: (url: string) => win.history.pushState({ __NA: true }, "", url),
    replace: (url: string) => win.history.replaceState({ __NA: true }, "", url),
    back: async () => {
      go(-1);
      await vi.advanceTimersByTimeAsync(200);
    },
  };
}

const settle = () => vi.advanceTimersByTimeAsync(200);

beforeEach(() => {
  vi.useFakeTimers();
});

describe("canGoBack", () => {
  it("es falso en la primera pantalla y verdadero después de entrar a otra", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    expect(nav.canGoBack()).toBe(false);
    f.push("/settings");
    expect(nav.canGoBack()).toBe(true);
    await f.back();
    expect(nav.canGoBack()).toBe(false);
  });

  it("reemplazar no cuenta como una pantalla más", () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.replace("/groups");
    expect(nav.canGoBack()).toBe(false);
    f.push("/groups/new");
    f.replace("/group/1");
    expect(nav.canGoBack()).toBe(true);
    expect(f.depth()).toBe(1);
  });

  it("sobrevive a una recarga y conserva la marca de Next", () => {
    const f = fakeWindow();
    createNavHistory(f.win);
    f.push("/settings");
    const again = fakeWindow(f.entries());
    expect(createNavHistory(again.win).canGoBack()).toBe(true);
    expect(again.win.history.state).toMatchObject({ __NA: true });
  });
});

describe("pestaña", () => {
  it("una pantalla nueva hereda la de la anterior y al volver recupera la suya", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    nav.setTab("groups");
    f.push("/u/1");
    expect(nav.tab()).toBe("groups");
    nav.setTab("home");
    await f.back();
    expect(nav.tab()).toBe("groups");
  });

  it("avisa cuando cambia", () => {
    const nav = createNavHistory(fakeWindow().win);
    const fn = vi.fn();
    nav.subscribe(fn);
    nav.setTab("stats");
    nav.setTab("stats");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});

describe("hojas", () => {
  it("atrás cierra la hoja, no cambia de pantalla y Next no se entera", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines");
    let release = () => {};
    const onClose = vi.fn(() => release());
    release = nav.openSheet(onClose);
    await settle();
    expect(f.depth()).toBe(2);
    await f.back();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(f.path()).toBe("/routines");
    expect(f.depth()).toBe(1);
    expect(f.next).not.toHaveBeenCalled();
  });

  it("cerrarla con un botón saca su entrada", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    const release = nav.openSheet(() => {});
    await settle();
    expect(f.depth()).toBe(1);
    release();
    await settle();
    expect(f.depth()).toBe(0);
    expect(f.next).not.toHaveBeenCalled();
  });

  it("con dos hojas, atrás cierra solo la de arriba", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    const first = vi.fn();
    let releaseSecond = () => {};
    const second = vi.fn(() => releaseSecond());
    nav.openSheet(first);
    releaseSecond = nav.openSheet(second);
    await settle();
    expect(f.depth()).toBe(2);
    await f.back();
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    expect(f.depth()).toBe(1);
  });

  it("cambiar una hoja por otra no mueve el historial", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    const release = nav.openSheet(() => {});
    await settle();
    release();
    nav.openSheet(() => {});
    await settle();
    expect(f.depth()).toBe(1);
  });

  it("si la hoja no se cierra con atrás, recupera su entrada", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    nav.openSheet(() => {}); // no se deja cerrar
    await settle();
    await f.back();
    expect(f.depth()).toBe(1);
  });

  it("con una hoja abierta, canGoBack habla de la pantalla", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    nav.openSheet(() => {});
    await settle();
    expect(nav.canGoBack()).toBe(false);
  });

  it("se saltea la entrada de una hoja que ya no está", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines");
    const release = nav.openSheet(() => {});
    await settle();
    f.push("/routines/1"); // navegó desde adentro sin cerrar
    release();
    await settle();
    expect(f.path()).toBe("/routines/1");
    await f.back();
    expect(f.path()).toBe("/routines");
    expect(f.depth()).toBe(1);
    expect(f.next).toHaveBeenCalledTimes(1);
  });

  it("al recargar con una hoja abierta, vuelve a la pantalla", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    nav.openSheet(() => {});
    await settle();
    const again = fakeWindow(f.entries());
    createNavHistory(again.win);
    await settle();
    expect(again.depth()).toBe(0);
  });
});

describe("lo que mueve la app no es un atrás de la persona", () => {
  it("una hoja abierta mientras se va la entrada de otra no se cierra sola", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    const release = nav.openSheet(() => {});
    await settle();
    release();
    await vi.advanceTimersByTimeAsync(1); // `go(-1)` pedido, `popstate` sin llegar
    const onClose = vi.fn();
    nav.openSheet(onClose);
    await settle();
    expect(onClose).not.toHaveBeenCalled();
    expect(f.depth()).toBe(1);
    await f.back();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("deshacer y volver a cambiar enseguida no abre la pregunta", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    const release = nav.guard(() => {});
    await settle();
    release();
    await vi.advanceTimersByTimeAsync(1);
    const ask = vi.fn();
    nav.guard(ask);
    await settle();
    expect(ask).not.toHaveBeenCalled();
    expect(f.depth()).toBe(1);
    await f.back();
    expect(ask).toHaveBeenCalledTimes(1);
  });
});

describe("closeSheetThen", () => {
  it("sin hojas sigue en el momento", () => {
    const go = vi.fn();
    createNavHistory(fakeWindow().win).closeSheetThen(go);
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("suelta la entrada de la hoja antes de seguir", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    const onClose = vi.fn();
    nav.openSheet(onClose);
    await settle();
    nav.closeSheetThen(() => f.push("/group/1"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(f.path()).toBe("/home");
    await settle();
    expect(f.path()).toBe("/group/1");
    expect(f.depth()).toBe(1);
  });

  it("si el navegador no contesta, sigue igual", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    nav.openSheet(() => {});
    await settle();
    f.win.history.go = () => {};
    const go = vi.fn();
    nav.closeSheetThen(go);
    await vi.advanceTimersByTimeAsync(600);
    expect(go).toHaveBeenCalledTimes(1);
  });
});

describe("returnTo", () => {
  it("vuelve hasta la pantalla anterior y avisa cuando llegó", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines");
    f.push("/routines/1");
    f.push("/routines/1/edit");
    const done = vi.fn();
    expect(nav.returnTo("/routines", done)).toBe(true);
    expect(done).not.toHaveBeenCalled();
    await settle();
    expect(f.path()).toBe("/routines");
    expect(f.depth()).toBe(1);
    expect(done).toHaveBeenCalledTimes(1);
    expect(f.next).toHaveBeenCalledTimes(1);
    expect(nav.canGoBack()).toBe(true);
  });

  it("si está dos veces, va a la más cercana", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    ["/group/1", "/u/2", "/group/1", "/group/1/settings"].forEach(f.push);
    nav.returnTo("/group/1", () => {});
    await settle();
    expect(f.depth()).toBe(3);
  });

  it("si no está, no mueve nada", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/groups/new");
    expect(nav.returnTo("/groups", vi.fn())).toBe(false);
    // Ni la propia pantalla ni una reemplazada cuentan como anteriores.
    expect(nav.returnTo("/groups/new", vi.fn())).toBe(false);
    f.replace("/group/1");
    f.push("/group/1/settings");
    expect(nav.returnTo("/groups/new", vi.fn())).toBe(false);
    await settle();
    expect(f.path()).toBe("/group/1/settings");
  });

  it("sin búsqueda encuentra la pantalla con filtros; con búsqueda, solo la misma", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/stats?range=year");
    f.push("/workout/w1");
    expect(nav.returnTo("/stats?range=week", vi.fn())).toBe(false);
    expect(nav.returnTo("/stats", vi.fn())).toBe(true);
    await settle();
    expect(f.path()).toBe("/stats");
  });

  it("cuenta bien con la entrada de una hoja en el medio y después de recargar", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines");
    const release = nav.openSheet(() => {});
    await settle();
    f.push("/routines/1/edit"); // navegó desde la hoja sin cerrarla
    release();
    await settle();
    const again = fakeWindow(f.entries());
    createNavHistory(again.win).returnTo("/routines", () => {});
    await settle();
    expect(again.path()).toBe("/routines");
    expect(again.depth()).toBe(1);
  });
});

describe("returnTo que no llega", () => {
  it("avisa que llegó cuando llegó", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines");
    f.push("/routines/1/edit");
    const done = vi.fn();
    nav.returnTo("/routines", done);
    await settle();
    expect(done).toHaveBeenCalledExactlyOnceWith(true);
  });

  it("si la entrada ya no existe, avisa que no llegó", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines");
    f.push("/routines/1/edit");
    f.win.history.go = () => {}; // sin entrada a esa distancia, el navegador no hace nada
    const done = vi.fn();
    nav.returnTo("/routines", done);
    await vi.advanceTimersByTimeAsync(600);
    expect(done).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("si cayó en otra pantalla, también", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    ["/routines", "/routines/1", "/routines/1/edit"].forEach(f.push);
    const go = f.win.history.go;
    f.win.history.go = () => go(-1);
    const done = vi.fn();
    nav.returnTo("/routines", done);
    await settle();
    expect(done).toHaveBeenCalledExactlyOnceWith(false);
  });
});

describe("guard", () => {
  it("atrás pregunta y la pantalla se queda, todas las veces", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines/1/edit");
    const ask = vi.fn();
    nav.guard(ask);
    await settle();
    await f.back();
    await f.back();
    expect(ask).toHaveBeenCalledTimes(2);
    expect(f.path()).toBe("/routines/1/edit");
    expect(f.next).not.toHaveBeenCalled();
  });

  it("dos atrás seguidos no se escapan: la pregunta recupera su entrada en el momento", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines/1/edit");
    nav.guard(() => {});
    await settle();
    f.win.history.go(-1);
    await vi.advanceTimersByTimeAsync(20);
    f.win.history.go(-1);
    await settle();
    expect(f.path()).toBe("/routines/1/edit");
    expect(f.next).not.toHaveBeenCalled();
  });

  it("volver a la pantalla después de preguntar no agrega entradas", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines/1/edit");
    const ask = vi.fn();
    nav.guard(ask);
    await settle();
    const before = f.pushes();
    for (let n = 0; n < 3; n++) await f.back();
    expect(ask).toHaveBeenCalledTimes(3);
    expect(f.pushes()).toBe(before);
    expect(f.depth()).toBe(2);
  });

  it("la hoja de la pregunta, abierta por un atrás, tampoco: otro atrás la cierra y otro vuelve a preguntar", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines/1/edit");
    let release = () => {};
    const closed = vi.fn(() => release());
    const ask = vi.fn(() => void (release = nav.openSheet(closed)));
    nav.guard(ask);
    await settle();
    const before = f.pushes();
    await f.back();
    await f.back();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(closed).toHaveBeenCalledTimes(1);
    await f.back();
    expect(ask).toHaveBeenCalledTimes(2);
    expect(f.pushes()).toBe(before);
    expect(f.path()).toBe("/routines/1/edit");
    // Después de un toque, una hoja vuelve a tener la suya.
    f.tap();
    nav.openSheet(() => {});
    await settle();
    expect(f.pushes()).toBeGreaterThan(before);
  });

  it("los pasos retroceden de a uno y el último atrás sale", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/groups");
    f.push("/group/1/season/new");
    let step = 3;
    const release = nav.guard(() => {
      if (--step === 1) release();
    });
    await settle();
    await f.back();
    await f.back();
    expect(step).toBe(1);
    expect(f.path()).toBe("/group/1/season/new");
    await f.back();
    expect(f.path()).toBe("/groups");
  });

  it("un atrás que se cruza con la vuelta a la pregunta no saca de la pantalla", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines/1/edit");
    const ask = vi.fn();
    nav.guard(ask);
    await settle();
    const go = f.win.history.go;
    // El navegador descarta el `go(1)` de la app y cumple el atrás de la persona.
    f.win.history.go = () => {
      f.win.history.go = go;
      go(-1);
    };
    go(-1);
    await settle();
    expect(f.path()).toBe("/routines/1/edit");
    expect(ask).toHaveBeenCalledTimes(1);
    expect(f.next).not.toHaveBeenCalled();
    await f.back();
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("si el atrás saltea la pantalla entera, vuelve y pregunta", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines");
    f.push("/routines/1/edit");
    const ask = vi.fn();
    nav.guard(ask);
    await settle();
    f.win.history.go(-3);
    await settle();
    expect(f.path()).toBe("/routines/1/edit");
    expect(ask).toHaveBeenCalledTimes(1);
    expect(f.next).not.toHaveBeenCalled();
  });

  it("con una hoja abierta, atrás cierra la hoja y no pregunta, aunque la hoja se haya abierto antes", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    let release = () => {};
    const onClose = vi.fn(() => release());
    release = nav.openSheet(onClose);
    const ask = vi.fn();
    nav.guard(ask);
    await settle();
    await f.back();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(ask).not.toHaveBeenCalled();
    await f.back();
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("salir de verdad cierra la hoja de la pregunta, no vuelve a preguntar y no deja pasos de más", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines");
    f.push("/routines/1/edit");
    const closed = vi.fn();
    const ask = vi.fn(() => void nav.openSheet(closed));
    nav.guard(ask);
    await settle();
    await f.back();
    nav.closeSheetThen(() => nav.returnTo("/routines", () => {}));
    await settle();
    expect(ask).toHaveBeenCalledTimes(1);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(nav.blocksUnload()).toBe(false);
    expect(f.path()).toBe("/routines");
    expect(f.depth()).toBe(1);
  });

  it("recargar pide confirmación mientras esté puesta, salvo que se diga que no", () => {
    const nav = createNavHistory(fakeWindow().win);
    const release = nav.guard(() => {});
    expect(nav.blocksUnload()).toBe(true);
    release();
    expect(nav.blocksUnload()).toBe(false);
    nav.guard(() => {}, false);
    expect(nav.blocksUnload()).toBe(false);
    expect(nav.askToLeave()).toBe(true);
  });

  it("`ask` puede salir en el momento, sin preguntar nada", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines");
    f.push("/workout/1");
    nav.guard(() => nav.closeSheetThen(() => nav.returnTo("/home", () => {})), false);
    await settle();
    await f.back();
    await settle();
    expect(f.path()).toBe("/home");
    expect(f.depth()).toBe(0);
  });

  it("la flecha pregunta solo si hay cambios, y sin cambios se suelta la entrada", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    expect(nav.askToLeave()).toBe(false);
    const ask = vi.fn();
    const release = nav.guard(ask);
    await settle();
    expect(nav.askToLeave()).toBe(true);
    expect(ask).toHaveBeenCalledTimes(1);
    release();
    await settle();
    expect(nav.askToLeave()).toBe(false);
    expect(f.depth()).toBe(0);
  });
});

describe("sin ningún toque desde que cargó", () => {
  /** Recargada en el editor, con Rutinas debajo. */
  function reloaded(activated: boolean | null) {
    const before = fakeWindow();
    createNavHistory(before.win);
    before.push("/routines");
    before.push("/routines/1/edit");
    return fakeWindow(before.entries(), activated);
  }

  it.each([false, null])("un borrador recuperado al montar no agrega entrada; atrás trae de vuelta y pregunta (%s)", async (activated) => {
    const f = reloaded(activated);
    const nav = createNavHistory(f.win);
    const ask = vi.fn();
    nav.guard(ask);
    await settle();
    expect(f.pushes()).toBe(0);
    await f.back();
    await settle();
    expect(f.path()).toBe("/routines/1/edit");
    expect(ask).toHaveBeenCalledTimes(1);
    expect(f.next).not.toHaveBeenCalled();
    expect(f.pushes()).toBe(0);
  });

  it("el primer toque le da su entrada; Escape no cuenta", async () => {
    const f = reloaded(false);
    createNavHistory(f.win).guard(() => {});
    await settle();
    f.key("Escape");
    expect(f.pushes()).toBe(0);
    f.tap();
    expect(f.pushes()).toBe(1);
    expect(f.depth()).toBe(3);
  });
});

describe("scroll", () => {
  it("entre una pantalla y su hoja no se toca; al cerrarla lo vuelve a manejar el navegador", async () => {
    const f = fakeWindow();
    const release = createNavHistory(f.win).openSheet(() => {});
    await settle();
    expect(f.scrolls()).toEqual(["manual", "manual"]);
    release();
    await settle();
    expect(f.win.history.scrollRestoration).toBe("auto");
  });

  it("cerrada con atrás, también", async () => {
    const f = fakeWindow();
    let release = () => {};
    release = createNavHistory(f.win).openSheet(() => release());
    await settle();
    await f.back();
    await settle();
    expect(f.depth()).toBe(0);
    expect(f.win.history.scrollRestoration).toBe("auto");
  });

  it("la pantalla que se abre desde una hoja no lo hereda, y la de abajo lo recupera al volver", async () => {
    const f = fakeWindow();
    const release = createNavHistory(f.win).openSheet(() => {});
    await settle();
    f.push("/routines/1"); // navegó desde adentro sin cerrar
    expect(f.win.history.scrollRestoration).toBe("auto");
    release();
    await settle();
    f.win.history.go(-2); // atrás mantenido: directo a la pantalla
    await settle();
    expect(f.depth()).toBe(0);
    expect(f.win.history.scrollRestoration).toBe("auto");
  });

  it("si la hoja se reemplaza por otra pantalla, esa tampoco lo hereda", async () => {
    const f = fakeWindow();
    createNavHistory(f.win).openSheet(() => {});
    await settle();
    f.replace("/group/1");
    expect(f.win.history.scrollRestoration).toBe("auto");
  });
});

describe("una pantalla que cambia su propia búsqueda", () => {
  async function dirty() {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/settings");
    f.push("/settings/profile");
    const ask = vi.fn();
    const release = nav.guard(ask);
    await settle();
    return { f, nav, ask, release };
  }

  it("con cambios sin guardar conserva la entrada de la pregunta y la dirección nueva", async () => {
    const { f, ask } = await dirty();
    f.replace("/settings/profile?tab=b");
    await settle();
    expect(f.depth()).toBe(3);
    for (let n = 0; n < 2; n++) {
      await f.back();
      expect(f.url()).toBe("/settings/profile?tab=b");
    }
    expect(ask).toHaveBeenCalledTimes(2);
    expect(f.pushes()).toBe(3);
    expect(f.next).not.toHaveBeenCalled();
  });

  it("salir sin guardar vuelve a la pantalla anterior, no a un duplicado", async () => {
    const { f, nav } = await dirty();
    f.replace("/settings/profile?tab=b");
    await f.back();
    nav.closeSheetThen(() => f.win.history.go(-1)); // lo que hace `useBack`
    await settle();
    expect(f.path()).toBe("/settings");
    expect(f.depth()).toBe(1);
  });

  it("al soltar la pregunta, la pantalla queda con la búsqueda nueva y el estado de Next que le corresponde", async () => {
    const { f, release } = await dirty();
    f.win.history.replaceState({ __NA: true, tree: "b" }, "", "/settings/profile?tab=b");
    release();
    await settle();
    expect(f.depth()).toBe(2);
    expect(f.url()).toBe("/settings/profile?tab=b");
    expect(f.win.history.state).toMatchObject({ tree: "b", elbravoNav: { i: 2, sheet: 0 } });
  });

  it("si cambia mientras se vuelve a la entrada de la pregunta, también", async () => {
    const { f } = await dirty();
    f.win.history.go(-1);
    await vi.advanceTimersByTimeAsync(6); // ya preguntó; `go(1)` en vuelo
    expect(f.depth()).toBe(2);
    f.replace("/settings/profile?tab=b");
    await settle();
    expect(f.depth()).toBe(3);
    expect(f.url()).toBe("/settings/profile?tab=b");
  });

  it("si se salió por un link, al volver la dirección es la de lo que se ve", async () => {
    const { f, release } = await dirty();
    f.replace("/settings/profile?tab=b");
    f.push("/help");
    release();
    await settle();
    await f.back();
    expect(f.depth()).toBe(2);
    expect(f.next).toHaveBeenCalledTimes(1);
    expect(f.url()).toBe("/settings/profile?tab=b");
  });

  it("lo anotado no se le pega a otra pantalla", async () => {
    const { f, release } = await dirty();
    f.replace("/settings/profile?tab=b");
    release();
    await settle();
    await f.back();
    expect(f.url()).toBe("/settings");
    f.push("/settings/profile");
    expect(f.url()).toBe("/settings/profile");
  });
});

describe("qué entradas existen", () => {
  /** En `/routines`, con una hoja que no se deja cerrar y sin toques después de un atrás. */
  async function untouched() {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines");
    const release = nav.openSheet(() => {});
    await settle();
    await f.back();
    expect(f.depth()).toBe(2);
    const go = vi.spyOn(f.win.history, "go");
    return { f, nav, release, go };
  }

  it.each(["push", "replace"] as const)("después de %s a otra pantalla no se busca la entrada de una hoja que quedó en la anterior", async (how) => {
    const { f, nav, release, go } = await untouched();
    f[how]("/group/1");
    expect(f.win.history.state).toMatchObject({ elbravoNav: { sheet: 0 } });
    release();
    await settle();
    nav.openSheet(() => {});
    await settle();
    expect(go).not.toHaveBeenCalled();
    expect(f.path()).toBe("/group/1");
  });

  it("si la entrada de adelante no contesta, no se la vuelve a buscar", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    nav.openSheet(() => {});
    await settle();
    const back = f.win.history.go;
    const go = vi.fn();
    f.win.history.go = go;
    back(-1);
    await vi.advanceTimersByTimeAsync(700);
    expect(go).toHaveBeenCalledTimes(1);
    nav.openSheet(() => {});
    await vi.advanceTimersByTimeAsync(700);
    expect(go).toHaveBeenCalledTimes(1);
  });

  it("adelante, a la entrada de una hoja ya cerrada: vuelve a la pantalla y Next no se entera", async () => {
    const f = fakeWindow();
    const release = createNavHistory(f.win).openSheet(() => {});
    await settle();
    release();
    await settle();
    f.win.history.go(1);
    await settle();
    expect(f.depth()).toBe(0);
    expect(f.next).not.toHaveBeenCalled();
  });

  it("dos hojas cerradas por código: la de adentro saca una entrada; las dos juntas, dos", async () => {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    const outer = vi.fn();
    const releaseOuter = nav.openSheet(outer);
    let releaseInner = nav.openSheet(() => {});
    await settle();
    releaseInner();
    await settle();
    expect(f.depth()).toBe(1);
    releaseInner = nav.openSheet(() => {});
    await settle();
    expect(f.depth()).toBe(2);
    releaseOuter();
    releaseInner();
    await settle();
    expect(f.depth()).toBe(0);
    expect(outer).not.toHaveBeenCalled();
    expect(f.next).not.toHaveBeenCalled();
  });
});

describe("guard, en el momento justo", () => {
  async function dirty(ask: () => void = () => {}) {
    const f = fakeWindow();
    const nav = createNavHistory(f.win);
    f.push("/routines");
    f.push("/routines/1/edit");
    nav.guard(ask);
    await settle();
    return { f, nav };
  }

  it("la pregunta recupera su entrada apenas llega el atrás, no un rato después", async () => {
    const { f } = await dirty();
    f.win.history.go(-1);
    await vi.advanceTimersByTimeAsync(5);
    expect(f.depth()).toBe(2);
    await vi.advanceTimersByTimeAsync(6);
    expect(f.depth()).toBe(3);
  });

  it("si se salteó la pantalla, vuelve de una a la entrada de la pregunta y la hoja no agrega otra", async () => {
    let nav: ReturnType<typeof createNavHistory> | undefined = undefined;
    const { f, nav: created } = await dirty(() => void nav!.openSheet(() => {}));
    nav = created;
    const before = f.pushes();
    f.win.history.go(-3);
    await vi.advanceTimersByTimeAsync(11);
    expect(f.depth()).toBe(3);
    await settle();
    expect(f.pushes()).toBe(before);
  });

  it("una entrada que no es de la app no se deshace: no se sabe dónde quedó", async () => {
    const f = fakeWindow([
      { url: "http://app.test/vieja", state: null },
      { url: "http://app.test/home", state: { __NA: true } },
    ]);
    const nav = createNavHistory(f.win);
    f.push("/routines/1/edit");
    nav.guard(() => {});
    await settle();
    f.win.history.go(-3);
    await settle();
    expect(f.path()).toBe("/vieja");
    expect(f.next).toHaveBeenCalledExactlyOnceWith("/vieja");
  });

  it("guardar mientras se vuelve a la entrada de la pregunta: sale igual, una sola vez", async () => {
    const { f, nav } = await dirty();
    f.win.history.go(-1);
    await vi.advanceTimersByTimeAsync(6); // `go(1)` en vuelo
    const done = vi.fn();
    nav.closeSheetThen(() => nav.returnTo("/routines", done));
    await settle();
    expect(done).toHaveBeenCalledExactlyOnceWith(true);
    expect(f.path()).toBe("/routines");
    expect(f.depth()).toBe(1);
  });
});
