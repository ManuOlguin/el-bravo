import { expect, test, type Page } from "@playwright/test";
import { creds, rewindLive, signInOnce, storedLive } from "./fixtures/helpers";

test.describe("aviso de entrenamiento en curso", () => {
  // Walter nunca guarda: su Inicio siempre tiene el afiche.
  signInOnce("walter");
  const id = () => creds().routines.walterPull;
  // `div`: el botón del medio también lleva `data-live-state`, y es un link.
  const banner = (page: Page) => page.getByTestId("bottom-stack").locator("div[data-live-state]").first();

  async function startAndLeave(page: Page, to: string) {
    await page.goto(`/routines/${id()}/live`);
    await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
    await expect.poll(async () => (await storedLive(page, id()))?.draft.exercises[0].sets[0].completed).toBe(true);
    await page.goto(to);
  }

  test("está en Inicio, en Rutinas y en el detalle, sin el tiempo; al registrar, con el tiempo; en el entrenamiento, no", async ({ page }) => {
    await startAndLeave(page, "/home");
    const body = banner(page).getByRole("link");
    await expect(body).toContainText("Entrenando · Tirón de Walter");
    await expect(body).toContainText("1 de 3 series");
    await expect(body).not.toContainText(/\d:\d\d/, { useInnerText: true }); // el del ancho de computadora no se ve
    for (const path of ["/routines", `/routines/${id()}`, "/routines/import"]) {
      await page.goto(path);
      await expect(banner(page).getByRole("link")).toContainText("Entrenando · Tirón de Walter");
    }
    await page.goto("/workout/new");
    await expect(banner(page).getByRole("link")).toContainText(/\d:\d\d · /);
    await expect(page.getByText("¿Vas a entrenar ahora?")).toHaveCount(0);
    await page.goto(`/routines/${id()}/live`);
    await expect(page.getByTestId("bottom-stack").locator("[data-live-state]")).toHaveCount(0);
  });

  test("pausar y reanudar desde otra pantalla, sin entrar al entrenamiento", async ({ page }) => {
    await startAndLeave(page, "/stats");
    await banner(page).getByRole("button", { name: "Pausar el entrenamiento" }).click();
    await expect(banner(page)).toHaveAttribute("data-live-state", "paused");
    await expect(banner(page).getByRole("link")).toContainText("Tirón de Walter en pausa");
    await expect(banner(page).getByRole("link")).toContainText("Recién · no cuenta");
    await expect(page).toHaveURL(/\/stats$/);
    expect((await storedLive(page, id()))?.draft.pauses).toHaveLength(1);
    await banner(page).getByRole("button", { name: "Reanudar el entrenamiento" }).click();
    await expect(banner(page)).not.toHaveAttribute("data-live-state", "paused");
    expect((await storedLive(page, id()))?.draft.pauses?.[0].resumedAtMs).not.toBeNull();
  });

  test("terminar abre el entrenamiento con la hoja de terminar, y no guarda ni descarta nada solo", async ({ page }) => {
    await startAndLeave(page, "/stats");
    await banner(page).getByRole("button", { name: "Terminar el entrenamiento" }).click();
    await expect(page).toHaveURL(new RegExp(`/routines/${id()}/live$`));
    const sheet = page.getByRole("dialog", { name: "¿Terminamos Tirón de Walter?" });
    await expect(sheet).toBeVisible();
    await sheet.getByRole("button", { name: "Seguir entrenando" }).click();
    await expect(sheet).toBeHidden();
    expect(await storedLive(page, id())).not.toBeNull();
    // El pedido valió una vez: recargar no vuelve a abrir la hoja.
    await page.reload();
    await expect(page.getByRole("button", { name: "Terminar", exact: true })).toBeEnabled();
    await expect(sheet).toBeHidden();
  });

  test("olvidado: pregunta si terminó y \"Terminar\" pasa a ser el botón principal", async ({ page }) => {
    await startAndLeave(page, "/stats");
    await rewindLive(page, id(), 112);
    await page.evaluate((key) => {
      const stored = JSON.parse(localStorage.getItem(key)!);
      stored.draft.exercises[0].sets[0].completedAt = Date.now() - 70 * 60_000;
      localStorage.setItem(key, JSON.stringify(stored));
    }, `workout-draft:live:${id()}`);
    await page.reload();
    await expect(banner(page)).toHaveAttribute("data-live-state", "stale");
    await expect(banner(page).getByRole("link")).toContainText("¿Terminaste Tirón de Walter?");
    await expect(banner(page).getByRole("link")).toContainText("Sin series hace 1 h 10 min");
    await expect(banner(page).getByRole("button", { name: "Terminar el entrenamiento" })).toHaveClass(/key-primary/);
  });

  test("dos pestañas: lo que se pausa en una se ve en la otra, también con el entrenamiento abierto", async ({ context, page }) => {
    await startAndLeave(page, "/stats");
    const other = await context.newPage();
    await other.goto(`/routines/${id()}/live`);
    await expect(other.getByRole("button", { name: "Terminar", exact: true })).toBeEnabled();
    await banner(page).getByRole("button", { name: "Pausar el entrenamiento" }).click();
    const foot = other.getByRole("region", { name: "En pausa" });
    await expect(foot).toBeVisible();
    await foot.getByRole("button", { name: "Reanudar" }).click();
    await expect(banner(page)).not.toHaveAttribute("data-live-state", "paused");
    // La serie tildada sigue ahí: la otra pestaña tomó solo la pausa.
    expect((await storedLive(page, id()))?.draft.exercises[0].sets[0].completed).toBe(true);
  });

  test("sin señal: ni el aviso ni \"Terminar\" sacan de la pantalla, y con señal andan", async ({ context, page }) => {
    await startAndLeave(page, "/stats");
    const title = page.getByRole("heading", { level: 1 });
    await expect(banner(page)).toBeVisible();
    await context.setOffline(true);
    for (const tap of [banner(page).getByRole("button", { name: "Terminar el entrenamiento" }), banner(page).getByRole("link")]) {
      await tap.click();
      await expect(page.getByText("No hay conexión. Tu entrenamiento sigue guardado en este teléfono.")).toBeVisible();
      await page.waitForTimeout(500); // lo que tardaría en salir
      await expect(page).toHaveURL(/\/stats$/);
      await expect(title).toBeVisible();
      await expect(banner(page)).toBeVisible();
    }
    await context.setOffline(false);
    // Lo que se tocó sin señal no quedó pendiente: abrir es abrir, sin la hoja de terminar.
    await banner(page).getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`/routines/${id()}/live$`));
    await expect(page.getByRole("button", { name: "Terminar", exact: true })).toBeEnabled();
    await expect(page.getByRole("dialog", { name: "¿Terminamos Tirón de Walter?" })).toBeHidden();
  });

  test("en tu perfil los \"Empezar\" también se apagan", async ({ page }) => {
    await page.goto("/profile");
    const start = page.locator("main").getByRole("link", { name: /^Empezar Tirón de Walter/ });
    await expect(start).toBeVisible();
    await expect(start).not.toHaveAttribute("aria-disabled", "true");
    await startAndLeave(page, "/profile");
    await expect(start).toHaveAttribute("aria-disabled", "true");
    // Al centro de la pantalla: al borde de abajo queda tapado por el aviso fijo y el toque forzado le pega al aviso.
    await start.evaluate((el) => el.scrollIntoView({ block: "center" }));
    await start.click({ force: true });
    await expect(page.getByText("Estás entrenando Tirón de Walter. Terminalo para empezar otra.")).toBeVisible();
    await expect(page).toHaveURL(/\/profile$/);
  });
});
