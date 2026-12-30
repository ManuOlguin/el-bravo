import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync("src/components/game/game.css", "utf8");

/** Lo que declara un selector exacto. En `game.css` cada regla va en un renglón. */
function rule(selector: string): string {
  const line = css.split("\n").find((l) => l.startsWith(`${selector} {`));
  if (!line) throw new Error(`Falta la regla ${selector}`);
  return line.slice(selector.length);
}

it("podio: tu escalón va en lima y sin borde", () => {
  const own = rule(".game-step[data-me]");
  expect(own).toContain("var(--color-primary-high)");
  expect(own).toContain("color: var(--color-on-primary)");
  expect(own).not.toContain("box-shadow");
});

it("tu fila: un lavado de lima, con los naranjas y los números de las demás", () => {
  const own = rule(".game-standing[data-me]");
  expect(own).toContain("color-mix(in srgb, var(--color-primary) 20%");
  expect(own).not.toContain("linear-gradient");
  expect(own).not.toContain("--color-on-primary");
  // Tu fila sigue siendo más alta: el nombre y los puntos van más grandes.
  expect(own).toContain("min-height: 80px");
  // No hay marcas propias: ticks, semanas y medalla tapada son los de cualquier fila.
  expect(css).not.toMatch(/\.game-standing\[data-me\] \.game-(tick|week|hidden-medal|standing-soft)/);
  // La cara sí: lima, para encontrarte.
  expect(rule(".game-standing[data-me] .game-face-fill")).toContain("var(--color-primary-high)");
});

it("el conector con quien tenés arriba acompaña al lavado", () => {
  expect(rule(".game-link")).toContain("color-mix(in srgb, var(--color-primary) 45%, transparent)");
});

it("el bloque lima del festejo sigue, con su nombre", () => {
  expect(rule(".game-standing[data-lime]")).toContain("color: var(--color-on-primary)");
  expect(css).toMatch(/\.game-standing\[data-lime\] \.game-week\[data-mark="met"\]/);
  const step = readFileSync("src/features/workout/celebration/MaskedPlaceStep.tsx", "utf8");
  expect(step).toContain("data-lime");
  expect(step).not.toContain("data-me");
});

it("fichas de reacción: 44 al tacto, 36 a la vista, y la tuya no cambia de tamaño", () => {
  expect(rule(".game-rx")).toMatch(/min-width: 44px; height: 44px/);
  const face = rule(".game-rx-face");
  expect(face).toContain("height: 36px");
  expect(face).toContain("border: 1.5px solid transparent");
  const mine = rule('.game-rx[aria-pressed="true"] .game-rx-face');
  expect(mine).toContain("color-mix(in srgb, var(--color-primary) 13%, var(--color-surface-1))");
  expect(mine).toContain("border-color: color-mix(in srgb, var(--color-primary) 45%, transparent)");
  expect(mine).not.toMatch(/height|padding|border-width|box-shadow|font/);
  expect(rule(".game-rx-grid")).toContain("minmax(44px, 1fr)");
  expect(rule(".game-rx-cell")).toContain("height: 44px");
  // Apretar largo no selecciona texto ni abre el menú del sistema.
  expect(rule(".game-rx")).toContain("-webkit-touch-callout: none");
});
