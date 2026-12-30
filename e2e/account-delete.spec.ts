import { expect, test, type Page } from "@playwright/test";
import { signInOnce } from "./fixtures/helpers";

// Entradas que gasta: 1 login (Sara) y 2 registros. El segundo aparato copia la cookie en vez de entrar.
const PASSWORD = "una-clave-larga-e2e";

async function register(page: Page, email: string) {
  await page.goto("/register");
  await page.getByLabel("Nombre").fill("Borrable E2E");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Contraseña").fill(PASSWORD);
  await page.getByRole("button", { name: "Crear mi cuenta" }).click();
  await expect(page).toHaveURL(/\/home$/);
}

test("pide contraseña y BORRAR, borra, cierra todos los aparatos y libera el correo", async ({ page, context, browser }) => {
  const email = `borrable-${Date.now()}@e2e.test`;
  await register(page, email);
  const otherDevice = await browser.newContext();
  await otherDevice.addCookies(await context.cookies());
  const other = await otherDevice.newPage();
  await other.goto("/home");
  await expect(other).toHaveURL(/\/home$/);
  await page.evaluate(() => {
    localStorage.setItem("workout-draft:log:new", "{}");
    localStorage.setItem("rest-timer:workout-draft:log:new", "{}");
  });

  await page.goto("/settings");
  await page.getByRole("link", { name: "Borrar mi cuenta" }).click();
  await expect(page).toHaveURL(/\/settings\/delete-account$/);
  await expect(page.getByRole("navigation")).toHaveCount(0); // pantalla de tarea: sin barra ni menú
  const submit = page.getByRole("button", { name: "Borrar mi cuenta" });
  for (const width of [375, 360, 320]) {
    await page.setViewportSize({ width, height: 812 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    expect((await submit.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  }
  await expect(submit).toBeDisabled();
  await page.getByLabel("Tu contraseña").fill("otra-clave");
  await expect(submit).toBeDisabled();
  await page.getByLabel("Para confirmar, escribí BORRAR").fill("borrar");
  await submit.click();
  await expect(page.getByText("La contraseña no es correcta.")).toBeVisible();

  await page.getByLabel("Tu contraseña").fill(PASSWORD);
  await expect(page.getByText("La contraseña no es correcta.")).toBeHidden();
  // Sin conexión: avisa y conserva lo escrito.
  await page.route("**/settings/delete-account", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()), { times: 1 });
  await submit.click();
  await expect(page.getByText("Se cortó la conexión.")).toBeVisible();
  await expect(page.getByLabel("Tu contraseña")).toHaveValue(PASSWORD);
  // Con la red lenta, el botón queda bloqueado: no se manda dos veces.
  let posts = 0;
  await page.route("**/settings/delete-account", async (r) => {
    if (r.request().method() === "POST") {
      posts++;
      await new Promise((done) => setTimeout(done, 1_000));
    }
    await r.continue();
  });
  await submit.click();
  await expect(page.locator('button[type="submit"]')).toBeDisabled();
  await expect(page.getByRole("heading", { name: "Borraste tu cuenta" })).toBeVisible();
  expect(posts).toBe(1);
  await expect(page.getByRole("navigation")).toHaveCount(0);
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.includes("workout-draft:")))).toEqual([]);

  await other.goto("/home");
  await expect(other).toHaveURL(/\/login/);
  await otherDevice.close();

  await page.getByRole("button", { name: "Ir a la entrada" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login\?next=/);
  await register(page, email);
});

test.describe("con un grupo propio", () => {
  signInOnce("sara");

  test("primero hay que pasarlo, y la ayuda cuenta qué se borra", async ({ page }) => {
    await page.goto("/settings/delete-account");
    await expect(page.getByRole("heading", { name: "Sos dueño de Temporadas E2E" })).toBeVisible();
    await expect(page.getByLabel("Tu contraseña")).toHaveCount(0);
    await page.getByRole("link", { name: "Ir a Temporadas E2E" }).click();
    await expect(page).toHaveURL(/\/group\//);
    await page.goto("/help/how");
    await expect(page.getByRole("heading", { name: "¿Qué pasa si borro mi cuenta?" })).toBeVisible();
  });
});
