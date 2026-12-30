import { expect, test, type Page } from "@playwright/test";
import { elsewhere, expectSummary, passCelebration, signInOnce, user } from "./fixtures/helpers";

signInOnce("wilma");

/** Las rutinas creadas acá se borran: otros specs cuentan con las de la siembra. */
const NAMES = ["Lo de hoy", "Lo de ayer"];
test.afterAll(async () => {
  for (const name of NAMES) await elsewhere("DELETE FROM Routine WHERE userId = ? AND name = ?", [user("wilma").id, name]);
});

async function trainBlank(page: Page) {
  await page.goto("/workout/live");
  await page.getByRole("button", { name: "Agregar ejercicio", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Agregar ejercicios" });
  await picker.getByLabel("Buscar ejercicio").fill("press de banca");
  await picker.getByRole("button", { name: /Press de Banca/ }).first().click();
  await picker.getByRole("button", { name: "Agregar 1 ejercicio" }).click();
  await page.getByLabel("Repeticiones, serie 1 de Press de Banca", { exact: true }).fill("8");
  await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
  await page.getByRole("button", { name: "Terminar", exact: true }).click();
  await page.getByRole("dialog", { name: "¿Terminamos el entrenamiento?" }).getByRole("button", { name: "Guardar 1 serie" }).click();
  await passCelebration(page);
  await expectSummary(page);
}

const sheet = (page: Page) => page.getByRole("dialog", { name: "Guardar como rutina" });

test("al terminar uno en blanco se guarda como rutina, con nombre, y se puede ir a verla", async ({ page }) => {
  await trainBlank(page);
  const card = page.getByRole("region", { name: "Recién guardado" });
  await expect(page.getByRole("button", { name: "Guardar como rutina" })).toHaveCount(1);
  await card.getByRole("button", { name: "Guardar como rutina" }).click();
  const name = sheet(page).getByLabel("Nombre");
  await expect(name).toHaveValue(/^Fuerza del \d{1,2} [a-z]{3}$/);

  await name.fill("  ");
  await sheet(page).getByRole("button", { name: "Guardar" }).click();
  await expect(sheet(page).getByText("Poné un nombre a la rutina")).toBeVisible();
  await name.fill(NAMES[0]);
  await sheet(page).getByRole("button", { name: "Guardar" }).click();
  await expect(sheet(page)).toBeHidden();
  await expect(card.getByText(`Guardaste la rutina ${NAMES[0]}.`)).toBeVisible();
  await card.getByRole("link", { name: `Ver la rutina ${NAMES[0]}` }).click();
  await page.waitForURL(/\/routines\/[a-z0-9]+$/);
  await expect(page.getByRole("heading", { name: NAMES[0], level: 1 })).toBeVisible();
  await expect(page.getByText("Press de Banca").first()).toBeVisible();
});

test("si salió sin guardarla, sigue en el detalle", async ({ page }) => {
  await trainBlank(page);
  const detail = new URL(page.url()).pathname;
  await page.getByRole("button", { name: "Listo" }).click();
  await page.waitForURL("**/home");
  await page.goto(detail);
  await page.getByRole("region", { name: "Ejercicios" }).getByRole("button", { name: "Guardar como rutina" }).click();
  await sheet(page).getByLabel("Nombre").fill(NAMES[1]);
  await page.keyboard.press("Enter");
  await expect(page.getByText(`Guardaste la rutina ${NAMES[1]}.`)).toBeVisible();
});

test("no se ofrece sin ejercicios", async ({ page }) => {
  await page.goto("/workout/new");
  await page.getByRole("radio", { name: "Running", exact: true }).click();
  await page.getByLabel("Duración en minutos").fill("20");
  await page.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await passCelebration(page);
  await expectSummary(page);
  await expect(page.getByRole("button", { name: "Guardar como rutina" })).toHaveCount(0);
});
