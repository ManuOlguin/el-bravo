/** Cuánto hay que mantener apretado. Menos que el menú contextual del teléfono (unos 500 ms): gana el nuestro. */
export const LONG_PRESS_MS = 450;
/** Más que esto es un scroll, no un toque. */
const SLOP = 10;

/** Lo que puede tardar el `click` después de levantar el dedo. */
const RELEASE_MS = 400;

/**
 * Se come el `click` de soltar un toque largo, caiga donde caiga: con el dedo, el navegador se lo da a lo que quedó
 * debajo, que ya es la hoja recién abierta. Uno solo: si se vuelve a apoyar, o pasa un momento sin que llegue, ya no.
 */
export function ignoreRelease(win: EventTarget): void {
  const listening = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(timer);
    listening.abort();
  };
  const lifted = () => {
    clearTimeout(timer);
    timer = setTimeout(stop, RELEASE_MS);
  };
  const opts = { capture: true, signal: listening.signal };
  win.addEventListener(
    "click",
    (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      stop();
    },
    opts
  );
  win.addEventListener("pointerdown", stop, opts);
  win.addEventListener("pointerup", lifted, opts);
  win.addEventListener("pointercancel", lifted, opts);
}

/**
 * Mantener apretado, sin DOM. `down` al apoyar, `move` al mover, `cancel` al levantar, salir o cancelar.
 * `held()` dice si este toque ya se disparó. Del `click` que llega al soltar se ocupa `ignoreRelease`.
 */
export function longPress(onLong: () => void) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let fired = false;
  let start = { x: 0, y: 0 };
  const cancel = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  return {
    down(x: number, y: number) {
      cancel();
      fired = false;
      start = { x, y };
      timer = setTimeout(() => {
        timer = null;
        fired = true;
        onLong();
      }, LONG_PRESS_MS);
    },
    move(x: number, y: number) {
      if (Math.hypot(x - start.x, y - start.y) > SLOP) cancel();
    },
    cancel,
    held: () => fired,
  };
}
