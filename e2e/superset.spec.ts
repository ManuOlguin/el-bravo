import { expect, test, type Page } from "@playwright/test";
import { elsewhere, expectSummary, liveBlock, passCelebration, signInOnce, user } from "./fixtures/helpers";

/** Superseries: unir y separar en el editor, y entrenar por rondas, con el descanso recién al cerrar cada una. */
const ID = "e2e-super";
const [PRESS, REMO, SENT] = ["Press de Banca", "Remo con Barra", "Sentadillas"];
/** Press lleva un calentamiento y tres series; Remo, dos: la tercera ronda es de Press solo. */
const ROUTINE = [
  { name: PRESS, rest: 60, sets: ["warmup", "normal", "normal", "normal"], kilos: 60 },
  { name: REMO, rest: 120, sets: ["normal", "normal"], kilos: 40 },
  { name: SENT, rest: 90, sets: ["normal", "normal"], kilos: 80 },
];

/** Deja la rutina como al principio. `groups`: el número de superserie de cada ejercicio. */
async function seed(groups: (number | null)[] = [], rest = 90) {
  await elsewhere("DELETE FROM Routine WHERE id = ?", [ID]);
  await elsewhere("INSERT INTO Routine (id, name, userId) VALUES (?, 'Para unir', ?)", [ID, user("wilma").id]);
  for (const [i, e] of ROUTINE.entries()) {
    const group = groups[i] ?? null;
    await elsewhere(
      `INSERT INTO RoutineExercise (id, routineId, exerciseId, position, restSeconds, supersetGroup, supersetRestSeconds) SELECT ?, ?, id, ?, ?, ${group ?? "NULL"}, ${group === null ? "NULL" : rest} FROM Exercise WHERE name = ? LIMIT 1`,
      [`${ID}-${i}`, ID, String(i), String(e.rest), e.name]
    );
    for (const [j, kind] of e.sets.entries())
      await elsewhere("INSERT INTO RoutineSet (id, routineExerciseId, position, kind, targetReps, targetWeightKg) VALUES (?, ?, ?, ?, 10, ?)", [`${ID}-${i}-${j}`, `${ID}-${i}`, String(j), kind, String(e.kilos)]);
  }
}

signInOnce("wilma");
test.afterAll(() => elsewhere("DELETE FROM Routine WHERE id = ?", [ID]));

const join = (page: Page, a: string, b: string) => page.getByRole("button", { name: `Unir ${a} y ${b}`, exact: true });
const tag = (page: Page, a: string, b: string) => page.getByRole("button", { name: `Superserie de ${a} y ${b}`, exact: true });
const sheet = (page: Page) => page.getByRole("dialog", { name: "Superserie", exact: true });
const undo = (page: Page) => page.getByRole("button", { name: "Deshacer" }).first();
const save = async (page: Page) => {
  await page.getByRole("button", { name: "Guardar cambios" }).tap();
  await page.waitForURL((u) => u.pathname === `/routines/${ID}`);
};
const edit = async (page: Page) => {
  await page.goto(`/routines/${ID}/edit`);
  await expect(page.locator("[data-sort-anchor]")).toHaveCount(3);
};

test.describe("en el editor", () => {
  test("unir, cambiar el descanso, separar y deshacer; cada tarjeta recupera el suyo", async ({ page }) => {
    await seed();
    await edit(page);
    await expect(liveBlock(page, PRESS)).toContainText("Descanso 1:00");
    await join(page, PRESS, REMO).tap();
    await expect(page.getByText(`Uniste ${PRESS} y ${REMO}.`)).toBeVisible();
    await expect(liveBlock(page, PRESS)).toContainText("Sin descanso");
    await expect(liveBlock(page, REMO)).toContainText("Descanso 2:00");
    await undo(page).tap();
    await expect(join(page, PRESS, REMO)).toBeVisible();
    await expect(liveBlock(page, PRESS)).toContainText("Descanso 1:00");

    await join(page, PRESS, REMO).tap();
    await tag(page, PRESS, REMO).tap();
    await expect(sheet(page).getByRole("button")).toContainText([/^$/, /2:00, al terminar los dos/, "Separar"]);
    await sheet(page).getByRole("button", { name: /^Descanso/ }).tap();
    await sheet(page).getByRole("button", { name: "0:45", exact: true }).tap();
    await expect(sheet(page)).toBeHidden();
    await expect(liveBlock(page, REMO)).toContainText("Descanso 0:45");

    await tag(page, PRESS, REMO).tap();
    await sheet(page).getByRole("button", { name: "Separar" }).tap();
    await expect(page.getByText(`Separaste ${PRESS} y ${REMO}.`)).toBeVisible();
    await expect(liveBlock(page, PRESS)).toContainText("Descanso 1:00");
    await expect(liveBlock(page, REMO)).toContainText("Descanso 2:00");
    await page.locator("[data-sonner-toast]", { hasText: "Separaste" }).getByRole("button", { name: "Deshacer" }).tap();
    await expect(liveBlock(page, REMO)).toContainText("Descanso 0:45");
    await save(page);

    // El detalle la muestra, sin controles.
    await expect(page.getByText("Superserie", { exact: true })).toHaveCount(1);
    await expect(tag(page, PRESS, REMO)).toHaveCount(0);
    await edit(page);
    await expect(tag(page, PRESS, REMO)).toBeVisible();
    await expect(join(page, REMO, SENT)).toBeVisible();
  });

  test("unir tres; quitar el del medio deja unidos a los otros dos, y Deshacer lo devuelve", async ({ page }) => {
    await seed();
    await edit(page);
    await join(page, PRESS, REMO).tap();
    await join(page, REMO, SENT).tap();
    await expect(liveBlock(page, REMO)).toContainText("Sin descanso");
    await tag(page, REMO, SENT).tap();
    await expect(sheet(page).getByText("2:00, al terminar la ronda")).toBeVisible();
    await page.goBack();
    await page.getByRole("button", { name: `Opciones de ${REMO}` }).tap();
    await page.getByRole("dialog", { name: REMO, exact: true }).getByRole("button", { name: "Quitar", exact: true }).tap();
    await expect(tag(page, PRESS, SENT)).toBeVisible();
    await page.locator("[data-sonner-toast]", { hasText: "Quitaste" }).getByRole("button", { name: "Deshacer" }).tap();
    await expect(tag(page, PRESS, REMO)).toBeVisible();
    await expect(tag(page, REMO, SENT)).toBeVisible();
  });

  test("ordenar: pasar por el medio no la rompe, quedarse en el medio sí, y Deshacer la rearma", async ({ page }) => {
    await seed([1, 1, null]);
    await edit(page);
    const up = async (times: number) => {
      await page.getByRole("button", { name: `Opciones de ${SENT}` }).tap();
      await page.getByRole("dialog", { name: SENT, exact: true }).getByRole("button", { name: "Ordenar" }).tap();
      const s = page.getByRole("dialog", { name: "Ordenar" });
      for (let i = 0; i < times; i++) await s.getByRole("button", { name: `Subir ${SENT}` }).tap();
      await s.getByRole("button", { name: "Listo" }).tap();
      await expect(s).toBeHidden();
    };
    await up(1);
    await expect(page.locator("[data-superset-link]")).toHaveText(["Unir", "Unir"]);
    await undo(page).tap();
    await expect(tag(page, PRESS, REMO)).toBeVisible();
    await expect(join(page, REMO, SENT)).toBeVisible();
    await up(2);
    await expect(page.locator("[data-superset-link]")).toHaveText(["Unir", "Superserie"]);
    await expect(tag(page, PRESS, REMO)).toBeVisible();
  });
});

test.describe("en vivo", () => {
  const check = (page: Page, set: string, name: string) => page.getByRole("button", { name: `Serie ${set} de ${name} hecha` });
  const next = (page: Page) => page.locator("[data-next]");
  const timer = (page: Page) => page.getByRole("timer", { name: "Descanso" });
  const isNext = (page: Page, set: string, name: string) => expect(next(page).getByRole("button", { name: `Serie ${set} de ${name} hecha` })).toBeVisible();
  const start = async (page: Page) => {
    await page.goto(`/routines/${ID}/live`);
    await isNext(page, "W", PRESS);
  };

  test("el calentamiento solo, rondas sin descanso en el medio, el que sobra y el resumen", async ({ page }) => {
    await seed([1, 1, null]);
    await start(page);
    await expect(liveBlock(page, PRESS)).toContainText("0 de 4 · Sin descanso");
    await expect(liveBlock(page, REMO)).toContainText("0 de 2 · Descanso 1:30");

    // El calentamiento descansa lo de su ejercicio, como siempre.
    await check(page, "W", PRESS).tap();
    await expect(timer(page)).toContainText(/1:00|0:5\d/);
    await expect(page.locator("[data-up-next]")).toHaveCount(0);
    await isNext(page, "1", PRESS);

    // Ronda 1: Press y Remo, y recién ahí el descanso, que es el de la superserie.
    await check(page, "1", PRESS).tap();
    await isNext(page, "1", REMO);
    await expect(next(page)).toBeInViewport({ ratio: 1 });
    await expect(timer(page)).toHaveCount(0);
    await check(page, "1", REMO).tap();
    await expect(timer(page)).toContainText(/1:30|1:2\d/);
    await expect(page.locator("[data-up-next]")).toHaveText(/Sigue\s*2\s*Press de Banca\s*60 × 10/);
    await isNext(page, "2", PRESS);
    await expect(next(page)).toBeInViewport({ ratio: 1 });

    // Destildar vuelve a abrir la ronda.
    await check(page, "1", PRESS).tap();
    await expect(timer(page)).toHaveCount(0);
    await isNext(page, "1", PRESS);
    await check(page, "1", PRESS).tap();
    await expect(timer(page)).toBeVisible();

    // Ronda 2, al revés. El descanso que venía se corta.
    await check(page, "2", REMO).tap();
    await expect(timer(page)).toHaveCount(0);
    await isNext(page, "2", PRESS);
    await check(page, "2", PRESS).tap();
    await expect(timer(page)).toBeVisible();

    // La que sobra se hace sola. Al volver a entrar, el descanso y lo que sigue están.
    await isNext(page, "3", PRESS);
    await check(page, "3", PRESS).tap();
    await expect(timer(page)).toBeVisible();
    await isNext(page, "1", SENT);
    await page.reload();
    await expect(page.locator("[data-up-next]")).toHaveText(/Sigue\s*1\s*Sentadillas\s*80 × 10/);

    // Un ejercicio suelto descansa como siempre, sin "Sigue".
    await check(page, "1", SENT).tap();
    await expect(timer(page)).toContainText(/1:30|1:2\d/);
    await expect(page.locator("[data-up-next]")).toHaveCount(0);

    await page.getByRole("button", { name: "Terminar", exact: true }).tap();
    await page.getByRole("dialog").getByRole("button", { name: /^Guardar \d+ series/ }).tap();
    await passCelebration(page);
    await expectSummary(page);
    await expect(page.getByRole("region", { name: "Ejercicios" }).getByText("Superserie", { exact: true })).toHaveCount(1);
  });

  test("tocar el enganche deja cambiar el descanso y separar solo por hoy", async ({ page }) => {
    await seed([1, 1, 1]);
    await start(page);
    await tag(page, REMO, SENT).tap();
    await sheet(page).getByRole("button", { name: "Separar" }).tap();
    await expect(tag(page, REMO, SENT)).toHaveCount(0);
    await expect(tag(page, PRESS, REMO)).toBeVisible();
    await expect(liveBlock(page, SENT)).toContainText("Descanso 1:30");
    await undo(page).tap();
    await expect(tag(page, REMO, SENT)).toBeVisible();
    await expect(page.getByRole("button", { name: /^Unir / })).toHaveCount(0);
  });
});

test("al registrar uno que ya pasó se ve el enganche, sin nada que tocar", async ({ page }) => {
  await seed([1, 1, null]);
  await page.goto(`/workout/new?routine=${ID}`);
  await expect(page.locator("[data-superset-link]")).toHaveText(["Superserie"]);
  await expect(page.locator("[data-superset-link]").getByRole("button")).toHaveCount(0);
});

for (const [where, url] of [["el editor", "edit"], ["en vivo", "live"]] as const)
  test(`a 320 px y letra al doble, en ${where} el enganche entra y no tapa los nombres`, async ({ page }) => {
    await seed([1, 1, null]);
    await page.setViewportSize({ width: 320, height: 700 });
    await page.addInitScript(() => addEventListener("DOMContentLoaded", () => (document.documentElement.style.fontSize = "200%")));
    await page.goto(`/routines/${ID}/${url}`);
    await expect(tag(page, PRESS, REMO)).toBeVisible();
    for (const pill of await page.locator("[data-superset-link] button > span").all()) {
      const box = (await pill.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(320);
      expect(await pill.evaluate((e) => e.scrollWidth <= e.clientWidth && e.scrollHeight <= e.clientHeight)).toBe(true);
      for (const name of await page.locator("[data-sort-anchor]").all()) {
        const n = (await name.boundingBox())!;
        expect(box.y + box.height <= n.y || n.y + n.height <= box.y).toBe(true);
      }
    }
    // Los ganchos quedan a los costados de la etiqueta, sin pisarla ni salirse.
    const label = (await tag(page, PRESS, REMO).locator("> span").boundingBox())!;
    const hooks = page.locator("[data-superset-link] > span");
    await expect(hooks).toHaveCount(2);
    for (const hook of await hooks.all()) {
      const h = (await hook.boundingBox())!;
      expect(h.x).toBeGreaterThanOrEqual(0);
      expect(h.x + h.width).toBeLessThanOrEqual(320);
      expect(h.x + h.width <= label.x || label.x + label.width <= h.x).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
