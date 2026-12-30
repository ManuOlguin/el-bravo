import { expect, test, type Page } from "@playwright/test";
import { addExercise, expectSummary, liveBlock, openLogPicker, passCelebration, signInOnce } from "./fixtures/helpers";

async function fillRun(page: Page) {
  await page.goto("/workout/new");
  await page.getByRole("radio", { name: "Running", exact: true }).click();
  await page.getByLabel("Duración en minutos").fill("30");
}

/** La tarjeta del perfil propio que cuenta los entrenamientos: "Tu entrenamiento" o "Tus N entrenamientos". */
async function expectWorkouts(page: Page, card: string) {
  await page.goto("/profile");
  await expect(page.getByRole("link", { name: card, exact: true })).toBeVisible();
}

test.describe.configure({ mode: "serial" });
signInOnce("olga");

test("sin conexión al guardar: muestra el error y al reintentar online queda 1 solo entrenamiento", async ({ page, context }) => {
  await fillRun(page);

  await context.setOffline(true);
  await page.getByRole("button", { name: "Guardar entrenamiento" }).click();
  const dialog = page.getByRole("dialog", { name: "Guardando tu entrenamiento" });
  await expect(dialog.getByRole("alert")).toContainText("No se pudo guardar. Está a salvo en este teléfono.");

  await context.setOffline(false);
  await dialog.getByRole("button", { name: "Reintentar" }).click();
  await passCelebration(page);
  await expectSummary(page);

  await expectWorkouts(page, "Tu entrenamiento");
});

test("se pierde la respuesta del servidor: el reintento no duplica (mismo clientRequestId)", async ({ page }) => {
  await fillRun(page);

  // La acción llega al servidor y se guarda, pero la respuesta no vuelve al navegador.
  let dropped = false;
  await page.route("**/workout/new", async (route) => {
    if (route.request().method() !== "POST" || dropped) return route.fallback();
    dropped = true;
    await route.fetch(); // el servidor procesa el POST
    await route.abort("connectionreset");
  });

  await page.getByRole("button", { name: "Guardar entrenamiento" }).click();
  const dialog = page.getByRole("dialog", { name: "Guardando tu entrenamiento" });
  await expect(dialog.getByText("No se pudo guardar. Está a salvo en este teléfono.")).toBeVisible();
  expect(dropped).toBe(true);

  await dialog.getByRole("button", { name: "Reintentar" }).click();
  const party = page.getByRole("dialog", { name: "Festejo del entrenamiento" });
  await expect(party).toContainText("Ya estaba guardado", { timeout: 30_000 });
  await expect(party).toContainText("No se duplicó.");
  await passCelebration(page);
  await expectSummary(page);

  await expectWorkouts(page, "Tus 2 entrenamientos");
});

test("se pierde la respuesta, se agrega algo y se vuelve a guardar: queda lo último", async ({ page }) => {
  await page.goto("/workout/new");
  await page.getByRole("radio", { name: "Fuerza", exact: true }).click();
  const picker = await openLogPicker(page);
  await picker.getByLabel("Buscar ejercicio").fill("press de banca");
  await picker.getByRole("button", { name: /^Press de Banca/ }).first().click();
  await picker.getByRole("button", { name: "Agregar 1 ejercicio" }).click();
  await page.getByLabel("Kilos, serie 1 de Press de Banca").fill("60");
  await page.getByLabel("Repeticiones, serie 1 de Press de Banca").fill("8");
  await page.getByLabel("Duración en minutos").fill("30");

  let dropped = false;
  await page.route("**/workout/new", async (route) => {
    if (route.request().method() !== "POST" || dropped || !(route.request().postData() ?? "").includes("clientRequestId")) return route.fallback();
    dropped = true;
    await route.fetch();
    await route.abort("connectionreset");
  });
  await page.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await page.getByRole("button", { name: "Volver a editar" }).click();
  expect(dropped).toBe(true);

  await page.getByLabel("Kilos, serie 2 de Press de Banca").fill("70");
  await page.getByLabel("Repeticiones, serie 2 de Press de Banca").fill("5");
  await page.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await expect(page.getByRole("dialog", { name: "Festejo del entrenamiento" })).toContainText("Quedó con lo último que cargaste.", { timeout: 30_000 });
  await passCelebration(page);
  await expectSummary(page);
  const exercises = page.getByRole("region", { name: "Ejercicios" });
  await expect(exercises).toContainText("60 kg × 8");
  await expect(exercises).toContainText("70 kg × 5");
  await expectWorkouts(page, "Tus 3 entrenamientos");
});

test("insistir con Escape mientras guarda no esconde el error", async ({ page }) => {
  await fillRun(page);
  await page.route("**/workout/new", async (route) => {
    if (route.request().method() !== "POST") return route.fallback();
    await new Promise((r) => setTimeout(r, 2000));
    await route.abort("connectionreset");
  });
  await page.getByRole("button", { name: "Guardar entrenamiento" }).click();
  await expect(page.getByRole("dialog", { name: "Guardando tu entrenamiento" })).toBeVisible();
  for (let i = 0; i < 6; i++) await page.keyboard.press("Escape");
  await expect(page.getByText("No se pudo guardar. Está a salvo en este teléfono.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Reintentar" })).toBeVisible();
});

test("en vivo, si falla el guardado y se cierra la app, siguen también las series sin tildar", async ({ page, context }) => {
  await page.goto("/routines/new");
  await page.getByLabel("Nombre").fill("Corte E2E");
  await addExercise(page, "press de banca", /^Press de Banca/);
  const bench = liveBlock(page, "Press de Banca");
  await bench.getByLabel("Kilos de la serie 1", { exact: true }).fill("50");
  await bench.getByLabel("Repeticiones de la serie 1", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Guardar rutina" }).click();
  await expect(page).toHaveURL(/\/routines$/);
  await page.getByRole("listitem").filter({ hasText: "Corte E2E" }).getByRole("link", { name: "Empezar" }).click();
  await expect(page).toHaveURL(/\/live$/);
  await liveBlock(page, "Press de Banca").getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();

  await context.setOffline(true);
  await page.getByRole("button", { name: "Terminar", exact: true }).click();
  await page.getByRole("dialog", { name: "¿Terminamos Corte E2E?" }).getByRole("button", { name: "Guardar 1 serie" }).click();
  await expect(page.getByText("No se pudo guardar. Está a salvo en este teléfono.")).toBeVisible();

  // Se cierra la app con el error a la vista.
  await context.setOffline(false);
  await page.reload();
  await expect(page.getByText("1 de 3 series", { exact: true })).toBeVisible();
});
