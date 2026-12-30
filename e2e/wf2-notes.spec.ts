import { expect, test, type Page } from "@playwright/test";
import { creds, elsewhere, expectSummary, loggedInPage, passCelebration, signInOnce, user } from "./fixtures/helpers";

const PUBLIC = "Subí la banca. Vamos por más";
const PRIVATE = "Me molestó el hombro derecho";

async function finishOne(page: Page) {
  await page.goto(`/routines/${creds().routines.wandaPush}/live`);
  await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
  await page.getByRole("button", { name: "Terminar", exact: true }).click();
  await page.getByRole("dialog", { name: "¿Terminamos Empuje WF2?" }).getByRole("button", { name: "Guardar 1 serie" }).click();
  await passCelebration(page);
  await expectSummary(page);
}

test.describe("resumen al terminar y notas", () => {
  signInOnce("wanda");

  test("el resumen no tiene la tarjeta \"Vos\": tres números y dos teclas gemelas", async ({ page }) => {
    await finishOne(page);
    await expect(page.getByText("Vos", { exact: true })).toHaveCount(0);
    const numbers = page.getByRole("region", { name: "Lo que hiciste" });
    await expect(numbers.getByText("ejercicio", { exact: true })).toBeVisible();
    await expect(numbers.getByText("serie", { exact: true })).toBeVisible();
    await expect(numbers.getByText("kg", { exact: true })).toBeVisible();
    await expect(numbers.getByRole("link")).toHaveCount(0);
    const saved = page.getByRole("region", { name: "Recién guardado" });
    const photo = saved.getByRole("button", { name: "Sumar foto" });
    const note = saved.getByRole("button", { name: "Escribir nota" });
    const [a, b] = [await photo.boundingBox(), await note.boundingBox()];
    expect(Math.abs(a!.width - b!.width)).toBeLessThan(2);
    expect(Math.abs(a!.y - b!.y)).toBeLessThan(2);
  });

  test("las dos notas: se escriben en una hoja, la pública la ve un amigo y la privada no", async ({ page, browser }) => {
    await finishOne(page);
    const id = page.url().match(/\/workout\/([a-z0-9]+)/)![1];
    await page.getByRole("button", { name: "Escribir nota" }).click();
    const sheet = page.getByRole("dialog", { name: "Notas de Empuje WF2" });
    await expect(sheet.getByText(/^La ve con el entrenamiento Walter E2E\.$/)).toBeVisible();
    await expect(sheet.getByText("No la ve nadie más.")).toBeVisible();
    await sheet.getByLabel("Para tus amigos").fill(PUBLIC);
    await sheet.getByLabel("Solo para vos").fill(PRIVATE);
    await sheet.getByRole("button", { name: "Guardar" }).click();
    await expect(sheet).toBeHidden();
    // En el mismo resumen quedan los dos renglones, y "Sumar una foto" debajo.
    const saved = page.getByRole("region", { name: "Recién guardado" });
    await expect(saved.getByRole("button", { name: /Para tus amigos/ })).toContainText(PUBLIC);
    await expect(saved.getByRole("button", { name: /Solo para vos/ })).toContainText(PRIVATE);
    await expect(saved.getByRole("button", { name: "Sumar una foto" })).toBeVisible();

    // Ya como detalle común: "Tus notas" con los dos renglones.
    await page.goto(`/workout/${id}`);
    const mine = page.getByRole("region", { name: "Tus notas" });
    await expect(mine.getByRole("button", { name: /Para tus amigos/ })).toContainText(PUBLIC);
    await expect(mine.getByRole("button", { name: /Solo para vos/ })).toContainText(PRIVATE);
    const [row] = (await elsewhere("SELECT notes, publicNote FROM Activity WHERE id = ?", [id])) as { notes: string; publicNote: string }[];
    expect(row).toEqual({ notes: PRIVATE, publicNote: PUBLIC });

    // Walter la sigue: ve la pública adentro de la tarjeta de Wanda, y la privada no viaja.
    const walter = await loggedInPage(browser, "walter");
    await walter.goto(`/workout/${id}`);
    await expect(walter.getByText(PUBLIC)).toBeVisible();
    expect(await walter.content()).not.toContain(PRIVATE);
    await expect(walter.getByRole("region", { name: "Tus notas" })).toHaveCount(0);
    await walter.goto("/home");
    const card = walter.locator("#tus-amigos").getByRole("listitem").filter({ has: walter.getByRole("link", { name: /Empuje WF2/ }) }).first();
    await expect(card.getByText(PUBLIC)).toBeVisible();
    expect(await walter.content()).not.toContain(PRIVATE);
    await walter.context().close();

    // Wilma no la sigue ni comparte grupo: no ve el entrenamiento.
    const wilma = await loggedInPage(browser, "wilma");
    await wilma.goto(`/workout/${id}`);
    await expect(wilma.getByRole("heading", { name: "No encontramos esta página" })).toBeVisible();
    expect(await wilma.content()).not.toContain(PUBLIC);
    await wilma.context().close();
  });

  test("editar: tocar un renglón abre la hoja en ese campo; vaciarlo lo borra; no pasa de 280", async ({ page }) => {
    const [{ id }] = (await elsewhere("SELECT id FROM Activity WHERE userId = ? AND publicNote IS NOT NULL ORDER BY createdAt DESC LIMIT 1", [user("wanda").id])) as { id: string }[];
    await page.goto(`/workout/${id}`);
    await page.getByRole("region", { name: "Tus notas" }).getByRole("button", { name: /Para tus amigos/ }).click();
    const sheet = page.getByRole("dialog", { name: "Notas de Empuje WF2" });
    const field = sheet.getByLabel("Para tus amigos");
    await expect(field).toBeFocused();
    await field.fill("a".repeat(300));
    await expect(field).toHaveValue("a".repeat(280));
    await expect(sheet.getByText("280 de 280")).toBeVisible();
    await field.fill("");
    await sheet.getByRole("button", { name: "Guardar" }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole("region", { name: "Tus notas" }).getByRole("button", { name: /Para tus amigos/ })).toContainText("Contales cómo te fue");
    const [row] = (await elsewhere("SELECT publicNote, notes FROM Activity WHERE id = ?", [id])) as { publicNote: string | null; notes: string | null }[];
    expect(row).toEqual({ publicNote: null, notes: PRIVATE });
  });

  test("registrar uno que ya hice: las dos notas se guardan; con uno en curso, el aviso queda arriba de Guardar", async ({ page }) => {
    // Uno en curso, para ver el aviso en el formulario.
    await page.goto(`/routines/${creds().routines.wandaPush}/live`);
    await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
    await page.goto("/home");
    await page.locator("main").getByRole("link", { name: "Registrar uno que ya hice" }).click();
    await expect(page).toHaveURL(/\/workout\/new/);
    const notice = page.getByTestId("bottom-stack").locator("[data-live-state]");
    const save = page.getByTestId("bottom-stack").getByRole("button", { name: /^Guardar/ });
    await expect(notice.getByRole("link")).toContainText(/\d:\d\d · /);
    expect((await notice.boundingBox())!.y).toBeLessThan((await save.boundingBox())!.y);

    await page.getByRole("radio", { name: "Running", exact: true }).click();
    await page.getByLabel("Duración en minutos").fill("30");
    await page.getByLabel("Para tus amigos").fill("Salí a correr");
    await page.getByLabel("Solo para vos").fill("Zapatillas nuevas");
    await save.click();
    await passCelebration(page);
    await expectSummary(page);
    const [row] = (await elsewhere("SELECT notes, publicNote FROM Activity WHERE userId = ? ORDER BY createdAt DESC LIMIT 1", [user("wanda").id])) as { notes: string; publicNote: string }[];
    expect(row).toEqual({ notes: "Zapatillas nuevas", publicNote: "Salí a correr" });
    // El que estaba en curso sigue en curso.
    await page.goto("/stats");
    await expect(page.getByTestId("bottom-stack").locator("[data-live-state]").first()).toBeVisible();
  });

  test("editar uno guardado trae las dos notas en sus campos", async ({ page }) => {
    const [{ id }] = (await elsewhere("SELECT id FROM Activity WHERE userId = ? AND publicNote = 'Salí a correr' LIMIT 1", [user("wanda").id])) as { id: string }[];
    await page.goto(`/workout/${id}/edit`);
    await expect(page.getByLabel("Para tus amigos")).toHaveValue("Salí a correr");
    await expect(page.getByLabel("Solo para vos")).toHaveValue("Zapatillas nuevas");
  });
});
