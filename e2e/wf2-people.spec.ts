import { expect, test } from "@playwright/test";
import { creds, elsewhere, signInOnce, user } from "./fixtures/helpers";

const forget = () =>
  elsewhere("DELETE FROM Routine WHERE userId = ? AND copiedFromRoutineId IN (?, ?)", [user("wanda").id, creds().routines.walterPull, creds().routines.wilmaCore]);

test.describe("copiar la rutina de alguien", () => {
  signInOnce("wanda");
  test.beforeAll(forget);
  test.afterAll(forget);

  test("desde las caras: la primera viene elegida y su rutina se copia", async ({ page }) => {
    await page.goto("/routines");
    await page.getByRole("link", { name: "Copiar la de un amigo" }).click();
    await expect(page).toHaveURL(/\/routines\/people$/);
    await expect(page.getByRole("heading", { name: "Rutinas de tu gente", level: 1 })).toBeVisible();
    const faces = page.getByRole("list", { name: "Tu gente" });
    await expect(faces.getByRole("button", { name: /Walter E2E/ })).toHaveAttribute("aria-pressed", "true");
    await expect(faces.getByRole("button", { name: /Walter E2E/ })).toContainText("1 rutina");
    await expect(page.getByRole("heading", { name: "Las de Walter" })).toBeVisible();
    await expect(page.getByText("1 ejercicio · 3 series")).toBeVisible();
    // Ya lo sigue: no se ofrece seguirlo.
    await expect(page.getByRole("button", { name: /^Seguir/ })).toHaveCount(0);

    await page.getByRole("button", { name: "Copiar Tirón de Walter" }).click();
    await expect(page.getByText("Copiada")).toBeVisible();
    await expect(page.getByRole("button", { name: "Copiar Tirón de Walter" })).toHaveCount(0);
    const copies = (await elsewhere("SELECT id FROM Routine WHERE userId = ? AND copiedFromRoutineId = ?", [user("wanda").id, creds().routines.walterPull])) as unknown[];
    expect(copies).toHaveLength(1);
    await page.reload();
    await expect(page.getByText("Copiada")).toBeVisible();
  });

  test("desde el buscador: separa a tu gente de las otras personas, y la elegida pasa primera", async ({ page }) => {
    await page.goto("/routines/people");
    const search = page.getByLabel("Buscar personas");
    await search.fill("wal");
    await expect(page.getByRole("region", { name: "De tu gente" }).getByRole("button", { name: /Walter E2E/ })).toContainText("1 rutina");
    await search.fill("wil");
    const others = page.getByRole("region", { name: "Otras personas" });
    await expect(others.getByRole("button", { name: /Wilma E2E/ })).toContainText("1 rutina");
    await others.getByRole("button", { name: /Wilma E2E/ }).click();

    await expect(search).toHaveValue("");
    const faces = page.getByRole("list", { name: "Tu gente" }).getByRole("button");
    await expect(faces.first()).toContainText("Wilma");
    await expect(faces.first()).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("heading", { name: "Las de Wilma" })).toBeVisible();
    // No la sigue: se ofrece, y copiar no lo exige.
    await expect(page.getByRole("button", { name: "Seguir a Wilma E2E" })).toBeVisible();
    await page.getByRole("button", { name: "Copiar Core de Wilma" }).click();
    await expect(page.getByText("Copiada")).toBeVisible();
  });

  test("alguien sin rutinas públicas: lo dice", async ({ page }) => {
    await page.goto("/routines/people");
    await page.getByLabel("Buscar personas").fill("tomi");
    const row = page.getByRole("button", { name: /Tomi E2E/ });
    await expect(row).toContainText("Sin rutinas públicas");
    await row.click();
    await expect(page.getByRole("heading", { name: "Tomi no compartió ninguna rutina" })).toBeVisible();
  });

  for (const width of [375, 320]) {
    test(`a ${width} px no hay scroll horizontal de página`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.goto("/routines/people");
      await expect(page.getByRole("heading", { name: "Las de Walter" })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }
});

test.describe("sin gente", () => {
  // Wilma no sigue a nadie ni está en un grupo.
  signInOnce("wilma");
  test("invita a buscar y a invitar", async ({ page }) => {
    await page.goto("/routines/people");
    await expect(page.getByRole("heading", { name: "Todavía no seguís a nadie" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Invitar a un amigo" })).toBeVisible();
    await expect(page.getByLabel("Buscar personas")).toBeVisible();
  });
});
