import { describe, expect, it } from "vitest";
import { EDGE, REVEAL, SLOP, swipe } from "./swipe";

const WIDTH = 375;
/** Un dedo que pasa por esos puntos (corrimiento desde donde se apoyó), cada `ms`. Devuelve dónde queda la fila en cada uno. */
function drag(points: [dx: number, dy: number][], { open = false, x = 250, ms = 50 } = {}) {
  const s = swipe();
  s.down({ x, y: 400, t: 0, open, width: WIDTH });
  const at = points.map(([dx, dy], i) => s.move(x + dx, 400 + dy, (i + 1) * ms));
  return { s, at, up: (wait = 200) => s.up(points.length * ms + wait) };
}

describe("para qué lado va", () => {
  it("un temblor no es nada: sigue siendo un toque", () => {
    const g = drag([[-SLOP + 1, 0], [0, SLOP - 1]]);
    expect(g.at).toEqual([null, null]);
    expect(g.s.held()).toBe(false);
    expect(g.up()).toBeNull();
  });
  it("hacia la izquierda se queda con el dedo, y arranca sin salto", () => {
    const g = drag([[-20, 4], [-50, 6]]);
    expect(g.at).toEqual([0, -30]);
    expect(g.s.held()).toBe(true);
  });
  it("más vertical que horizontal es scroll, y ya no cambia aunque después se tuerza", () => {
    const g = drag([[-12, 14], [-90, 20], [-200, 20]]);
    expect(g.at).toEqual([null, null, null]);
    expect(g.s.held()).toBe(false);
    expect(g.up()).toBeNull();
  });
  it("una vez tomada, torcerse para abajo no la suelta", () => expect(drag([[-20, 0], [-60, 90]]).at).toEqual([0, -40]));
  it("cerrada, hacia la derecha no hace nada, ni volviendo", () => {
    const g = drag([[20, 0], [-80, 0]]);
    expect(g.at).toEqual([null, null]);
    expect(g.up()).toBeNull();
  });
  it("abierta, hacia la derecha la trae", () => expect(drag([[20, 0], [60, 0]], { open: true }).at).toEqual([-REVEAL, -REVEAL + 40]));
  it("no pasa de los topes", () => {
    expect(drag([[-20, 0], [-240, 0], [150, 0]]).at).toEqual([0, -REVEAL, 0]);
  });
});

describe("el borde de la pantalla es del teléfono", () => {
  it.each([EDGE - 1, WIDTH - EDGE + 1])("desde x=%i no se toma", (x) => expect(drag([[-30, 0], [-90, 0]], { x }).at).toEqual([null, null]));
  it.each([EDGE, WIDTH - EDGE])("desde x=%i sí", (x) => expect(drag([[-20, 0], [-30, 0]], { x }).at).toEqual([0, -10]));
});

describe("al soltar", () => {
  const past = -(20 + REVEAL / 2);
  it("queda abierta si se corrió más de la mitad", () => {
    expect(drag([[-20, 0], [past - 2, 0]]).up()).toBe(true);
    expect(drag([[-20, 0], [past + 2, 0]]).up()).toBe(false);
  });
  it("abierta, vuelve si se la trajo más de la mitad", () => {
    expect(drag([[20, 0], [-past + 2, 0]], { open: true }).up()).toBe(false);
    expect(drag([[20, 0], [-past - 2, 0]], { open: true }).up()).toBe(true);
  });
  it("un envión corto alcanza, para los dos lados", () => {
    expect(drag([[-20, 0], [-45, 0]], { ms: 16 }).up(8)).toBe(true);
    expect(drag([[20, 0], [45, 0]], { ms: 16, open: true }).up(8)).toBe(false);
  });
  it("el mismo envión con el dedo frenado antes de levantar, no", () => expect(drag([[-20, 0], [-45, 0]], { ms: 16 }).up(300)).toBe(false));
  it("vuelve si el envión final fue de vuelta, aunque estuviera pasada la mitad", () => {
    expect(drag([[-20, 0], [-126, 0], [-100, 0]], { ms: 40 }).up(8)).toBe(false);
  });
  it("si el teléfono corta el gesto queda como estaba", () => {
    for (const open of [false, true]) {
      const g = drag([[open ? 20 : -20, 0], [open ? 110 : -110, 0]], { open });
      expect(g.s.cancel()).toBe(open);
      expect(g.s.held()).toBe(false);
    }
  });
  it("después de soltar, el próximo movimiento no es de nadie", () => {
    const g = drag([[-20, 0], [-90, 0]]);
    g.up();
    expect(g.s.move(10, 400, 999)).toBeNull();
    expect(g.up()).toBeNull();
  });
});
