/**
 * Dueño único de lo que la app agrega al historial del navegador. Guarda una marca propia dentro de
 * `history.state`, al lado de la de Next: qué tan adentro estás (`i`), cuántas hojas hay abiertas en esa
 * entrada (`sheet`), qué pestaña está marcada (`tab`) y qué pantallas quedaron debajo (`trail`: profundidad y
 * camino con búsqueda, de la más vieja a la más nueva).
 * También deja las pantallas de la barra en su lugar: Inicio primero y una pestaña justo encima (`NavRoots`).
 */
export type NavMark = { i: number; sheet: number; tab: string | null; trail: [number, string][] };

const KEY = "elbravoNav";
const EMPTY: NavMark = { i: 0, sheet: 0, tab: null, trail: [] };
/** El historial del navegador guarda pocas entradas (Chrome, 50): más caminos no sirven. */
const MAX_TRAIL = 50;
/** Si el navegador no contesta a `history.go`, no dejamos a nadie esperando. */
const TRAVERSE_TIMEOUT_MS = 500;
/** Lo mismo al reacomodar una pestaña: si se abandona antes de tiempo, la persona termina en otra pantalla. */
const REBASE_TIMEOUT_MS = 3000;
/** Lo que se le da a React para cerrar una hoja después de un "atrás". */
const SETTLE_MS = 100;

/** Lo que se usa de `window` (en los tests se reemplaza por uno de mentira). */
export type NavWindow = {
  history: Pick<History, "state" | "pushState" | "replaceState" | "go" | "scrollRestoration">;
  location: Pick<Location, "href">;
  addEventListener: Window["addEventListener"];
  navigator?: { userActivation?: Pick<UserActivation, "hasBeenActive"> };
  scrollY?: number;
  scrollTo?: (x: number, y: number) => void;
};

/**
 * Las pantallas de la barra. Desde una de `tabs`, atrás va a `home`; desde `home`, se sale. `open` muestra `home`
 * cuando la entrada la agregamos nosotros y Next no la conoce.
 */
export type NavRoots = { home: string; tabs: readonly string[]; open(home: string): void };

/** `guard`: no es una hoja, es la pregunta de una pantalla con cambios sin guardar. */
type OpenSheet = { onClose: () => void; guard?: true; unload?: boolean };

export function createNavHistory(win: NavWindow) {
  const h = win.history;
  const rawPush = h.pushState.bind(h);
  const rawReplace = h.replaceState.bind(h);
  const listeners = new Set<() => void>();
  let sheets: OpenSheet[] = [];
  let waiting: Array<() => void> = [];
  let traversing = false;
  /** Se está volviendo a la entrada de la pregunta o de una hoja que sigue abierta. */
  let returning = false;
  /** Hasta qué hoja hay entradas en el historial para esta pantalla, estés parado donde estés. */
  let ahead = 0;
  /**
   * Hubo un toque desde que cargó la página y desde el último atrás. Chrome saltea con el botón atrás las entradas que se agregan sin uno, y con
   * ellas la pantalla entera: hasta que haya un toque no se agrega nada, se vuelve a las que ya estaban.
   */
  let touched = win.navigator?.userActivation?.hasBeenActive ?? false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let roots: NavRoots | null = null;
  /** La pantalla de la barra que se está llevando a su lugar, y lo que Next pidió mientras tanto. */
  let moving: { href: string; data: unknown; tab: string | null; scrollY: number; queue: Array<() => void> } | null = null;
  /** El navegador no contestó: no se insiste hasta la próxima pantalla. */
  let gaveUp = false;

  const read = (): NavMark => (h.state as Record<string, NavMark> | null)?.[KEY] ?? EMPTY;
  const isMarked = () => !!(h.state as Record<string, unknown> | null)?.[KEY];
  const withMark = (data: unknown, mark: NavMark) => ({ ...(data as object | null), [KEY]: mark });
  const pageOf = (url: string | URL) => {
    const u = new URL(url, win.location.href);
    return u.pathname + u.search;
  };
  const pathHere = () => new URL(win.location.href).pathname;
  /** Lo que se ve ahora. Una pantalla puede cambiar su propia búsqueda: sus otras entradas se ponen al día al pisarlas. */
  const seen = (data: unknown = h.state) => ({ data, url: pageOf(win.location.href) });
  let shown = seen();
  let current = read();
  const changed = () => {
    current = read();
    listeners.forEach((fn) => fn());
  };

  h.pushState = (data, unused, url) => {
    if (moving) return void moving.queue.push(() => h.pushState(data, unused, url));
    const from = read();
    // La pestaña se hereda: una pantalla interna queda en la pestaña desde la que se abrió.
    const here: [number, string] = [from.i - from.sheet, pageOf(win.location.href)];
    const trail = [...from.trail, here].slice(-MAX_TRAIL);
    rawPush(withMark(data, { i: from.i + 1, sheet: 0, tab: from.tab, trail }), unused, url);
    // La entrada nueva copia el valor de la hoja desde la que se navegó.
    h.scrollRestoration = "auto";
    ahead = 0;
    shown = seen(data);
    gaveUp = false;
    changed();
    queueMicrotask(reconcile);
  };
  h.replaceState = (data, unused, url) => {
    if (moving) return void moving.queue.push(() => h.replaceState(data, unused, url));
    const from = read();
    const here = pageOf(win.location.href);
    const to = url == null ? here : pageOf(url);
    // Con otra búsqueda es la misma pantalla: conserva sus hojas y su pregunta.
    const moved = to.split("?")[0] !== here.split("?")[0];
    rawReplace(withMark(data, { ...from, sheet: moved ? 0 : from.sheet }), unused, url);
    if (moved) {
      h.scrollRestoration = "auto";
      ahead = 0;
      gaveUp = false;
      queueMicrotask(reconcile);
    }
    shown = seen(data);
    changed();
  };

  function traverse(delta: number, back = false) {
    traversing = true;
    returning = back;
    clearTimeout(timer);
    timer = setTimeout(() => {
      traversing = returning = false;
      ahead = read().sheet;
      flush();
    }, TRAVERSE_TIMEOUT_MS);
    h.go(delta);
  }

  /**
   * Las pantallas de la barra tienen un lugar fijo: `home` es la primera entrada y una pestaña va justo encima. Si se
   * llegó de otra forma (desde una pantalla interna, por un link, directo por la dirección), se la lleva ahí sin que
   * Next se entere. Devuelve si hay que esperar al historial.
   */
  function rebase(): boolean {
    const mark = read();
    if (!roots || gaveUp || sheets.length > 0 || mark.sheet > 0) return false;
    const path = pathHere();
    const isTab = roots.tabs.includes(path);
    if (!isTab && path !== roots.home) return false;
    const placed = isTab ? mark.i === 1 && mark.trail[0]?.[1].split("?")[0] === roots.home : mark.i === 0;
    // Una pestaña agrega una entrada: sin un toque, Chrome la saltearía.
    if (placed || (isTab && !touched)) return false;
    moving = { href: win.location.href, data: h.state, tab: mark.tab, scrollY: win.scrollY ?? 0, queue: [] };
    if (mark.i === 0) {
      place(roots);
      return false;
    }
    traversing = true;
    clearTimeout(timer);
    timer = setTimeout(() => {
      traversing = false;
      gaveUp = true;
      const late = moving;
      moving = null;
      late?.queue.forEach((fn) => fn());
      flush();
    }, REBASE_TIMEOUT_MS);
    h.go(-mark.i);
    return true;
  }

  /** Parados en la primera entrada: deja la pantalla que se movía en su lugar. */
  function place({ home, tabs }: NavRoots) {
    const m = moving;
    if (!m) return;
    moving = null;
    if (tabs.includes(new URL(m.href).pathname)) {
      // Sin la marca de Next: al volver, `popstate` sabe que esta pantalla hay que pedirla.
      if (pathHere() !== home) rawReplace(withMark(null, EMPTY), "", home);
      const trail: NavMark["trail"] = [[0, pageOf(win.location.href)]];
      rawPush(withMark(m.data, { i: 1, sheet: 0, tab: m.tab, trail }), "", m.href);
    } else {
      rawReplace(withMark(m.data, { ...EMPTY, tab: m.tab }), "", m.href);
    }
    h.scrollRestoration = "auto";
    win.scrollTo?.(0, m.scrollY);
    ahead = 0;
    shown = seen(m.data);
    changed();
    m.queue.forEach((fn) => fn());
  }

  /** Iguala las entradas de hoja del historial con las hojas abiertas en pantalla. */
  function reconcile() {
    if (traversing || rebase()) return;
    const mark = read();
    if (sheets.length < mark.sheet) return traverse(sheets.length - mark.sheet);
    if (sheets.length > mark.sheet) {
      if (touched) {
        // Entre una pantalla y sus hojas el scroll no se toca. Es un valor de cada entrada: las demás pantallas siguen igual.
        h.scrollRestoration = "manual";
        for (let n = mark.sheet + 1; n <= sheets.length; n++) {
          rawPush(withMark(h.state, { ...mark, i: mark.i + n - mark.sheet, sheet: n }), "");
        }
        ahead = sheets.length;
        changed();
      } else if (ahead > mark.sheet) {
        return traverse(Math.min(sheets.length, ahead) - mark.sheet, true);
      }
    } else if (mark.sheet === 0) {
      h.scrollRestoration = "auto";
    }
    flush();
  }

  function flush() {
    const run = waiting;
    waiting = [];
    run.forEach((fn) => fn());
  }

  win.addEventListener(
    "popstate",
    (e) => {
      const own = traversing;
      const wasReturning = returning;
      traversing = returning = false;
      clearTimeout(timer);

      if (moving && roots) {
        e.stopImmediatePropagation();
        const { i } = read();
        // Un atrás de la persona se cruzó en el camino: nuestro movimiento está por llegar; si no llega, se pide el resto.
        if (i > 0) {
          traversing = true;
          timer = setTimeout(() => h.go(-i), TRAVERSE_TIMEOUT_MS);
          return;
        }
        // El navegador no tiene que llevar el scroll al de la entrada por la que se pasa.
        h.scrollRestoration = "manual";
        place(roots);
        return reconcile();
      }

      const landed = read();
      const base = current.i - current.sheet;
      const guard = sheets.find((s) => s.guard);
      // Con cambios sin guardar nadie sale de la pantalla sin pasar por la pregunta: ni con dos atrás que se pisan ni
      // porque el navegador se salteó entradas. Se vuelve, sin que Next se entere.
      if (guard && (!own || wasReturning) && isMarked() && landed.i - landed.sheet !== base) {
        e.stopImmediatePropagation();
        // Si se cruzó con la vuelta, ya se preguntó.
        if (!wasReturning) waiting.push(() => sheets.includes(guard) && guard.onClose());
        touched = false;
        return traverse(base + Math.min(1, Math.max(ahead, current.sheet)) - landed.i, true);
      }

      if (roots && pathHere() === roots.home && isMarked() && !(h.state as Record<string, unknown>).__NA) {
        e.stopImmediatePropagation();
        touched = false;
        ahead = 0;
        shown = seen();
        changed();
        [...sheets].reverse().forEach((s) => s.onClose());
        flush();
        return roots.open(roots.home);
      }

      const prev = current;
      if (landed.i - landed.sheet !== base || !isMarked()) shown = seen();
      else if (pageOf(win.location.href) !== shown.url) rawReplace(withMark(shown.data, landed), "", shown.url);
      changed();
      // Se pudo haber dejado con una hoja abierta.
      if (current.sheet === 0 && sheets.length === 0) h.scrollRestoration = "auto";
      const samePage = (prev.sheet > 0 || current.sheet > 0) && prev.i - prev.sheet === current.i - current.sheet;
      // Entre una pantalla y sus hojas no cambia nada para Next: si se enterara, cancelaría lo que esté cargando.
      if (samePage || wasReturning) e.stopImmediatePropagation();
      ahead = samePage ? Math.max(ahead, prev.sheet, current.sheet) : current.sheet;
      if (!own) touched = false;
      // Una entrada de hoja sin su hoja (se navegó desde adentro, o se recargó): se saltea.
      if (current.sheet > sheets.length) return traverse(sheets.length - current.sheet);
      // Lo movió la app, no la persona: nadie pidió cerrar nada.
      if (own || (samePage && current.sheet >= prev.sheet)) return reconcile();
      if (sheets.length > current.sheet) {
        // Puede haber más hojas que entradas: cada paso atrás cierra una, de arriba hacia abajo.
        const closing = samePage ? sheets.slice(-(prev.sheet - current.sheet)) : sheets.slice(current.sheet);
        [...closing].reverse().forEach((s) => s.onClose());
        // La pregunta nunca se cierra sola: recupera su entrada ya, para que otro atrás enseguida no se lleve los cambios.
        if (sheets[0]?.guard && current.sheet === 0) reconcile();
        // Si alguna hoja no se cerró, vuelve a tener la suya.
        else setTimeout(reconcile, SETTLE_MS);
        return;
      }
      flush();
    },
    { capture: true }
  );

  // Lo que Chrome cuenta como un toque. Escape no: también cierra diálogos.
  const onGesture = (e: Event) => {
    if (touched || (e as KeyboardEvent).key === "Escape") return;
    touched = true;
    if (read().sheet === 0) reconcile();
  };
  win.addEventListener("pointerup", onGesture, { capture: true });
  win.addEventListener("keydown", onGesture, { capture: true });

  if (!isMarked()) {
    rawReplace(withMark(h.state, EMPTY), "");
  } else if (current.sheet > 0) {
    traverse(-current.sheet);
  }

  /** Anota algo que atrás tiene que cerrar. Devuelve cómo sacarlo. */
  function add(sheet: OpenSheet) {
    // La pregunta va siempre debajo de las hojas: con una hoja abierta, atrás cierra la hoja y no pregunta.
    sheets = sheet.guard ? [sheet, ...sheets] : [...sheets, sheet];
    // En un microtask: si en el mismo render se cierra una hoja y se abre otra, el historial no se mueve.
    queueMicrotask(reconcile);
    return () => {
      if (!sheets.includes(sheet)) return;
      sheets = sheets.filter((s) => s !== sheet);
      queueMicrotask(reconcile);
    };
  }

  return {
    /** Hay una pantalla de la app antes que esta. */
    canGoBack: () => read().i - read().sheet > 0,
    /** Desde cuándo se conocen las pantallas de la barra. Lo llama `AppShell`. */
    setRoots(next: NavRoots) {
      roots = next;
      queueMicrotask(reconcile);
    },
    tab: () => moving?.tab ?? read().tab,
    setTab(tab: string) {
      if (moving) {
        moving.tab = tab;
        return changed();
      }
      const mark = read();
      if (mark.tab === tab) return;
      rawReplace(withMark(h.state, { ...mark, tab }), "");
      changed();
    },
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    /** Anota una hoja abierta. Devuelve cómo sacarla. */
    openSheet: (onClose: () => void) => add({ onClose }),
    /** Mientras esté puesta, atrás llama a `ask` y la pantalla se queda. Devuelve cómo sacarla. */
    guard: (ask: () => void, unload = true) => add({ onClose: ask, guard: true, unload }),
    /** Recargar o cerrar la página tiene que pedir confirmación. */
    blocksUnload: () => sheets.some((s) => s.unload),
    /** Si hay cambios sin guardar, pregunta y devuelve `true`. Lo usa la flecha. */
    askToLeave() {
      const guard = sheets.find((s) => s.guard);
      guard?.onClose();
      return !!guard;
    },
    /**
     * Vuelve hasta la pantalla anterior más cercana con ese camino y después llama a `done`, que recibe si llegó:
     * esa entrada puede no existir más. Devuelve `false` si no hay ninguna. Sin `?` en `href`, vale también la misma pantalla con filtros. Va dentro de `closeSheetThen`.
     */
    returnTo(href: string, done: (arrived: boolean) => void) {
      const mark = read();
      const target = pageOf(href);
      const same = (path: string) => path === target || (!target.includes("?") && path.split("?")[0] === target);
      const found = mark.trail.findLast(([, path]) => same(path));
      if (!found) return false;
      waiting.push(() => done(same(pageOf(win.location.href))));
      traverse(found[0] - mark.i);
      return true;
    },
    /** Cierra las hojas abiertas, espera a que el historial las suelte y recién ahí sigue. No pregunta: es una salida decidida. */
    closeSheetThen(go: () => void) {
      const closing = sheets;
      sheets = [];
      [...closing].reverse().forEach((s) => !s.guard && s.onClose());
      waiting.push(go);
      reconcile();
    },
  };
}

export type NavHistory = ReturnType<typeof createNavHistory>;
