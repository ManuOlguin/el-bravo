import { expect, test, type Page } from "@playwright/test";
import { creds, elsewhere, signInOnce, storedLive, user } from "./fixtures/helpers";

const nav = (page: Page) => page.getByRole("navigation", { name: "Navegación principal" });
const openSheet = async (page: Page) => {
  await nav(page).getByRole("button", { name: "Entrenar" }).click();
  const sheet = page.getByRole("dialog", { name: "Entrenar" });
  await expect(sheet).toBeVisible();
  return sheet;
};

test.describe("hoja Entrenar, con rutinas", () => {
  signInOnce("wanda");
  const extra = (n: number) => Array.from({ length: n }, (_, i) => `e2e-wf2-extra-${i}`);
  const addRoutines = async (n: number) => {
    for (const id of extra(n)) await elsewhere("INSERT IGNORE INTO Routine (id, name, userId) VALUES (?, ?, ?)", [id, `Extra ${id.slice(-1)}`, user("wanda").id]);
  };
  test.afterEach(() => elsewhere("DELETE FROM Routine WHERE id LIKE 'e2e-wf2-extra-%'", []));

  test("con una rutina: un afiche con Empezar, en blanco y registrar; atrás la cierra", async ({ page }) => {
    await page.goto("/stats");
    const sheet = await openSheet(page);
    await expect(sheet.getByRole("link", { name: "Empezar Empuje WF2" })).toHaveAttribute("href", `/routines/${creds().routines.wandaPush}/live`);
    await expect(sheet.getByRole("link", { name: "Entrenamiento en blanco" })).toHaveAttribute("href", "/workout/live");
    await expect(sheet.getByRole("link", { name: "Registrar uno que ya hice" })).toHaveAttribute("href", "/workout/new");
    await page.goBack();
    await expect(sheet).toBeHidden();
    await expect(page).toHaveURL(/\/stats$/);
  });

  test("con dos: lado a lado. Con cuatro: se deslizan y asoma la siguiente", async ({ page }) => {
    await addRoutines(1);
    await page.goto("/stats");
    let sheet = await openSheet(page);
    await expect(sheet.getByRole("link", { name: /^(Empezar|Repetir) / })).toHaveCount(2);
    await page.goBack();

    await addRoutines(3);
    await page.reload();
    sheet = await openSheet(page);
    const starts = sheet.getByRole("link", { name: /^(Empezar|Repetir) / });
    await expect(starts).toHaveCount(4);
    const row = sheet.getByRole("list", { name: "Tus rutinas" });
    expect(await row.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    // La hoja no se ensancha: lo que desliza es la fila.
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });

  test("empezar desde la hoja abre el entrenamiento; después el botón del medio lleva ahí y muestra el tiempo", async ({ page }) => {
    await page.goto("/stats");
    const sheet = await openSheet(page);
    await sheet.getByRole("link", { name: "Empezar Empuje WF2" }).click();
    await expect(page).toHaveURL(/\/live$/);
    await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
    await expect.poll(async () => (await storedLive(page, creds().routines.wandaPush))?.draft.exercises[0].sets[0].completed).toBe(true);
    await page.goto("/stats");
    await expect(nav(page).getByRole("button", { name: "Entrenar" })).toHaveCount(0);
    const center = nav(page).locator("a[data-live-state]");
    await expect(center).toHaveAttribute("data-live-state", "rest");
    await expect(center).toContainText("Descanso");
    await expect(center).toContainText(/\d:\d\d/);
    await center.click();
    await expect(page).toHaveURL(/\/live$/);
    await expect(page.getByRole("dialog", { name: "Entrenar" })).toHaveCount(0);
  });

  test("en Inicio, registrar es el renglón chico", async ({ page }) => {
    await page.goto("/home");
    await expect(page.locator("main").getByRole("link", { name: "Registrar uno que ya hice" })).toHaveAttribute("href", "/workout/new");
    await expect(page.getByRole("link", { name: "Registrar entrenamiento" })).toHaveCount(0);
  });
});

test.describe("hoja Entrenar, sin rutinas", () => {
  // Tomi no tiene rutinas en el seed. Si algún día las tiene, usar otra cuenta sin rutinas.
  signInOnce("tomi");

  test("ofrece crear o copiar, y en blanco pasa a ser el botón principal", async ({ page }) => {
    await page.goto("/stats");
    const sheet = await openSheet(page);
    await expect(sheet.getByText("Todavía no tenés rutinas.")).toBeVisible();
    await expect(sheet.getByRole("link", { name: "Crear una" })).toHaveAttribute("href", "/routines/new");
    await expect(sheet.getByRole("link", { name: "Copiar una" })).toBeVisible();
    await expect(sheet.getByRole("link", { name: "Entrenamiento en blanco" })).toHaveClass(/key-primary/);
    await expect(sheet.getByRole("link", { name: "Registrar uno que ya hice" })).toBeVisible();
  });
});
