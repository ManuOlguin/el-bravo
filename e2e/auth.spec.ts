import { expect, test } from "@playwright/test";
import { creds, login, user } from "./fixtures/helpers";

const LOSES_DRAFT = "Tenés un entrenamiento sin guardar en este teléfono. Si cerrás sesión, se pierde.";

test.describe("auth", () => {
  test("registro y logout", async ({ page }) => {
    const email = `nuevo-${Date.now()}@e2e.test`;
    await page.goto("/register");
    await page.getByLabel("Nombre").fill("Nuevo E2E");
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Contraseña").fill("una-clave-larga-e2e");
    await page.getByRole("button", { name: "Crear mi cuenta" }).click();
    await expect(page).toHaveURL(/\/home$/);

    await page.goto("/settings");
    await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
    await page.getByRole("dialog", { name: "¿Dónde cerrás sesión?" }).getByRole("button", { name: /^En este teléfono/ }).click();
    await expect(page).toHaveURL(/\/login/);

    // Sin sesión, una página privada manda al login con `next`.
    await page.goto("/home");
    await expect(page).toHaveURL(/\/login\?next=%2Fhome/);
  });

  test("cerrar sesión no le deja al que entra después el entrenamiento a medias", async ({ page }) => {
    await login(page, "ana");
    await page.goto("/workout/new");
    await page.getByLabel("Duración en minutos").fill("47");
    await page.goto(`/routines/${creds().routines.anaPush}/live`);
    await page.getByRole("button", { name: /^Serie 1 de .+ hecha$/ }).first().click();
    await expect(page.getByText(/^1 de \d+ series$/)).toBeVisible();
    await page.evaluate(() => localStorage.setItem("elbravo:rest-sound", "off"));

    await page.goto("/settings");
    await expect(page.getByText(/^Entrenando · /)).toBeVisible();
    await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "¿Dónde cerrás sesión?" });
    await expect(sheet.getByText(LOSES_DRAFT)).toBeVisible();
    await sheet.getByRole("button", { name: /^En este teléfono/ }).click();
    await expect(page).toHaveURL(/\/login/);

    await login(page, "beto");
    await page.goto("/workout/new");
    await expect(page.getByLabel("Duración en minutos")).toHaveValue("");
    await page.goto("/settings");
    await expect(page.getByRole("button", { name: "Cerrar sesión", exact: true })).toBeVisible();
    await expect(page.getByText(/^(Entrenando · |¿Terminaste )/)).toHaveCount(0);
    // Las preferencias del teléfono se quedan.
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /^(workout-draft|rest-timer):/.test(k)))).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem("elbravo:rest-sound"))).toBe("off");
    // Sin nada a medias, la hoja no avisa.
    await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
    await expect(sheet.getByRole("button", { name: /^En este teléfono/ })).toBeVisible();
    await expect(sheet.getByText(LOSES_DRAFT)).toHaveCount(0);
  });

  test("con la sesión vencida, el entrenamiento a medias vuelve solo para quien lo empezó", async ({ page, context }) => {
    const leaveUnfinished = async () => {
      await page.goto("/workout/new");
      await page.getByLabel("Duración en minutos").fill("47");
      await page.goto(`/routines/${creds().routines.anaPush}/live`);
      await page.getByRole("button", { name: /^Serie 1 de .+ hecha$/ }).first().click();
      await expect(page.getByText(/^1 de \d+ series$/)).toBeVisible();
      await page.goto("/settings");
      await expect(page.getByText(/^Entrenando · /)).toBeVisible();
    };
    await login(page, "ana");
    await leaveUnfinished();
    await context.clearCookies();
    await login(page, "ana");
    await page.goto("/workout/new");
    await expect(page.getByLabel("Duración en minutos")).toHaveValue("47");
    await expect(page.getByText(/^Entrenando · /)).toBeVisible();

    await context.clearCookies();
    await login(page, "beto");
    await page.goto("/workout/new");
    await expect(page.getByRole("button", { name: "Guardar entrenamiento" })).toBeVisible();
    await expect(page.getByLabel("Duración en minutos")).toHaveValue("");
    await expect(page.getByText(/^(Entrenando · |¿Terminaste )/)).toHaveCount(0);
    await page.goto(`/routines/${creds().routines.anaPush}/live`);
    await expect(page.getByRole("button", { name: /^Serie 1 de .+ hecha$/ })).toHaveCount(0);
    // Y no queda guardado en el teléfono.
    expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /^(workout-draft|rest-timer):/.test(k)))).toEqual([]);
  });

  test("cerrar sesión en todos lados también limpia lo que quedó a medias; sin conexión, no", async ({ page, context }) => {
    // Cuenta propia: cerrar en todos lados invalida las sesiones de los otros specs.
    await page.goto("/register");
    await page.getByLabel("Nombre").fill("Cierra E2E");
    await page.getByLabel("Email").fill(`cierra-${Date.now()}@e2e.test`);
    await page.getByLabel("Contraseña").fill("una-clave-larga-e2e");
    await page.getByRole("button", { name: "Crear mi cuenta" }).click();
    await expect(page).toHaveURL(/\/home$/);
    await page.goto("/workout/new");
    await page.getByLabel("Duración en minutos").fill("47");
    await page.goto("/help/report");
    await page.getByLabel("¿Qué pasó?").fill("Algo privado");
    await page.goto("/settings");
    const report = () => page.evaluate(() => sessionStorage.getItem("elbravo:problem-report"));
    const drafts = () => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("workout-draft:")).length);
    expect(await drafts()).toBe(1);

    const logout = async () => {
      await page.getByRole("button", { name: "Cerrar sesión", exact: true }).click();
      await page.getByRole("dialog", { name: "¿Dónde cerrás sesión?" }).getByRole("button", { name: /^En todos lados/ }).click();
    };
    await context.setOffline(true);
    await logout();
    await expect(page.getByText("No pudimos conectarnos. Probá de nuevo.")).toBeVisible();
    expect(await drafts()).toBe(1);
    expect(await report()).toBe("Algo privado");
    await context.setOffline(false);
    await logout();
    await expect(page).toHaveURL(/\/login/);
    expect(await drafts()).toBe(0);
    expect(await report()).toBeNull();
  });

  test("registro con email repetido muestra el error del campo", async ({ page }) => {
    await page.goto("/register");
    await page.getByLabel("Nombre").fill("Repetido");
    await page.getByLabel("Email").fill(user("ana").email);
    await page.getByLabel("Contraseña").fill("una-clave-larga-e2e");
    await page.getByRole("button", { name: "Crear mi cuenta" }).click();
    await expect(page.getByText("Ya hay una cuenta con ese email.")).toBeVisible();
  });

  test("login con ?next= vuelve a la página pedida", async ({ page }) => {
    await page.goto("/routines");
    await expect(page).toHaveURL(/\/login\?next=%2Froutines/);
    const u = user("ana");
    await page.getByLabel("Email").fill(u.email);
    await page.getByLabel("Contraseña").fill(u.password);
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(page).toHaveURL(/\/routines$/);
    await expect(page.getByRole("heading", { name: "Rutinas" })).toBeVisible();
  });

  test("una invitación sobrevive a pasar de ingresar a crear cuenta", async ({ page }) => {
    await page.goto("/groups/join?token=NOEXISTE");
    await expect(page).toHaveURL(/\/login\?next=/);
    const next = new URL(page.url()).searchParams.get("next");
    expect(next).toBe("/groups/join?token=NOEXISTE");
    await page.getByRole("link", { name: "Crear mi cuenta" }).click();
    await expect(page).toHaveURL(/\/register\?next=/);
    expect(new URL(page.url()).searchParams.get("next")).toBe(next);
  });

  test("abrir la app sin red muestra la pantalla de sin conexión", async ({ page, context }) => {
    await page.goto("/login");
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Sin conexión" })).toBeVisible();
    await context.setOffline(false);
    await page.getByRole("link", { name: "Reintentar" }).click();
    await expect(page.getByLabel("Email")).toBeVisible();
  });

  test("next externo se ignora (open redirect)", async ({ page }) => {
    await login(page, "ana", { next: "/\t/evil.example" });
    await expect(page).toHaveURL(/localhost:\d+\/home$/);
  });

  test("bloqueo después de 5 intentos fallidos", async ({ page }) => {
    const u = user("lock");
    await page.goto("/login");
    await page.getByLabel("Email").fill(u.email);
    const alert = page.locator("form").getByRole("alert");
    for (let i = 0; i < 5; i++) {
      await page.getByLabel("Contraseña").fill(`mala-${i}-clave`);
      await Promise.all([page.waitForResponse((r) => r.request().method() === "POST"), page.getByRole("button", { name: "Ingresar" }).click()]);
      await expect(alert).toHaveText("Email o contraseña incorrectos.");
    }
    // El sexto intento queda bloqueado aunque la contraseña sea la correcta.
    await page.getByLabel("Contraseña").fill(u.password);
    await page.getByRole("button", { name: "Ingresar" }).click();
    await expect(alert).toContainText("Demasiados intentos");
    await expect(page).toHaveURL(/\/login/);
  });

  test("cambiar la contraseña cierra la otra sesión", async ({ browser }) => {
    const u = user("pass");
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const a = await ctxA.newPage();
    const b = await ctxB.newPage();
    await login(a, "pass");
    await login(b, "pass");

    const newPassword = `${u.password}-nueva`;
    await a.goto("/settings/password");
    await a.getByLabel("La de ahora", { exact: true }).fill(u.password);
    await a.getByLabel("La nueva", { exact: true }).fill(newPassword);
    await a.getByRole("button", { name: "Cambiar contraseña" }).click();
    await expect(a.getByText("Cambiaste tu contraseña. Cerramos tus otras sesiones.")).toBeVisible();

    // La sesión que cambió la contraseña sigue; la otra queda revocada.
    await a.goto("/home");
    await expect(a).toHaveURL(/\/home$/);
    await b.goto("/home");
    await expect(b).toHaveURL(/\/login\?next=%2Fhome&expired=1/);
    await expect(b.getByText("Tu sesión se cerró")).toBeVisible();

    // La contraseña vieja ya no sirve y la nueva sí.
    await b.getByLabel("Email").fill(u.email);
    await b.getByLabel("Contraseña").fill(u.password);
    await b.getByRole("button", { name: "Ingresar" }).click();
    await expect(b.locator("form").getByRole("alert")).toHaveText("Email o contraseña incorrectos.");
    await b.getByLabel("Contraseña").fill(newPassword);
    await b.getByRole("button", { name: "Ingresar" }).click();
    await expect(b).toHaveURL(/\/home$/);

    await ctxA.close();
    await ctxB.close();
  });
});
