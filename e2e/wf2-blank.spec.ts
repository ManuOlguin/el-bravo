import { expect, test, type Page } from "@playwright/test";
import { creds, elsewhere, expectSummary, passCelebration, rewindLive, signInOnce, storedLive, user } from "./fixtures/helpers";

async function addPress(page: Page) {
  await page.getByRole("button", { name: "Agregar ejercicio", exact: true }).click();
  const picker = page.getByRole("dialog", { name: "Agregar ejercicios" });
  await picker.getByLabel("Buscar ejercicio").fill("press de banca");
  await picker.getByRole("button", { name: /Press de Banca/ }).first().click();
  await picker.getByRole("button", { name: "Agregar 1 ejercicio" }).click();
}

test.describe("entrenamiento en blanco", () => {
  signInOnce("wanda");

  test("sin ejercicios no queda nada en curso", async ({ page }) => {
    await page.goto("/workout/live");
    await expect(page.getByRole("heading", { name: "Entrenamiento", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Empezá por un ejercicio" })).toBeVisible();
    await page.waitForTimeout(600); // más que la espera del guardado
    expect(await page.evaluate(() => localStorage.getItem("workout-draft:live:blank"))).toBeNull();
    await page.getByRole("button", { name: "Terminar", exact: true }).click();
    const sheet = page.getByRole("dialog", { name: "Todavía no hiciste ninguna serie" });
    await expect(sheet.getByRole("button", { name: /^Guardar/ })).toHaveCount(0);
    await sheet.getByRole("button", { name: "Descartar entrenamiento" }).click();
    await page.getByRole("dialog", { name: "¿Descartar el entrenamiento?" }).getByRole("button", { name: "Descartar" }).click();
    await expect(page).toHaveURL(/\/home$/);
    await expect(page.getByText("Descartaste el entrenamiento.")).toBeVisible();
  });

  test("se suman ejercicios, se tilda y se guarda sin rutina", async ({ page }) => {
    await page.goto("/workout/live");
    await addPress(page);
    await page.getByLabel("Repeticiones, serie 1 de Press de Banca", { exact: true }).fill("8");
    await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
    await expect.poll(() => page.evaluate(() => localStorage.getItem("workout-draft:live:blank") !== null)).toBe(true);

    // Salir y volver: sigue donde estaba.
    await page.goto("/stats");
    await page.goto("/workout/live");
    await expect(page.getByText("1 de 3 series", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Terminar", exact: true }).click();
    await page.getByRole("dialog", { name: "¿Terminamos el entrenamiento?" }).getByRole("button", { name: "Guardar 1 serie" }).click();
    await passCelebration(page);
    await expectSummary(page);
    await expect(page.getByRole("heading", { name: "Fuerza", level: 1 })).toBeVisible();
    const [saved] = (await elsewhere("SELECT routineId FROM Activity WHERE userId = ? ORDER BY createdAt DESC LIMIT 1", [user("wanda").id])) as { routineId: string | null }[];
    expect(saved.routineId).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem("workout-draft:live:blank"))).toBeNull();
  });

  test("si se quita el único ejercicio, tampoco queda nada en curso", async ({ page }) => {
    await page.goto("/workout/live");
    await addPress(page);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("workout-draft:live:blank") !== null)).toBe(true);
    await page.getByRole("button", { name: "Opciones de Press de Banca" }).click();
    await page.getByRole("button", { name: "Quitar", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Empezá por un ejercicio" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => localStorage.getItem("workout-draft:live:blank"))).toBeNull();
  });

  test("con ejercicios y sin tildar nada, pasada la hora no se pierde: está el aviso y abre con la lista", async ({ page }) => {
    await page.goto("/workout/live");
    await addPress(page);
    await expect.poll(() => page.evaluate(() => localStorage.getItem("workout-draft:live:blank") !== null)).toBe(true);
    await page.goto("/stats");
    await rewindLive(page, "blank", 61);
    await page.reload();
    await expect(page.getByTestId("bottom-stack").locator("div[data-live-state]").getByRole("link")).toContainText("Entrenando0 de 3 series");
    await page.goto("/workout/live");
    await expect(page.getByLabel("Repeticiones, serie 1 de Press de Banca", { exact: true })).toBeVisible();
    expect((await storedLive(page, "blank"))?.draft.exercises).toHaveLength(1);
  });

  for (const how of ["al abrirlo", "con la pantalla abierta desde entonces"] as const) {
    test(`una lista armada hace 20 horas, ${how}: se guarda con la fecha de hoy y pocos minutos`, async ({ page }) => {
      if (how !== "al abrirlo") await page.clock.install({ time: Date.now() - 20 * 3_600_000 });
      await page.goto("/workout/live");
      await addPress(page);
      await expect.poll(() => storedLive(page, "blank")).not.toBeNull();
      if (how === "al abrirlo") {
        await page.goto("/stats");
        await rewindLive(page, "blank", 20 * 60);
        await page.goto("/workout/live");
      } else await page.clock.setSystemTime(Date.now());
      await page.getByLabel("Repeticiones, serie 1 de Press de Banca", { exact: true }).fill("8");
      await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
      await page.getByRole("button", { name: "Terminar", exact: true }).click();
      await page.getByRole("dialog", { name: "¿Terminamos el entrenamiento?" }).getByRole("button", { name: "Guardar 1 serie" }).click();
      await passCelebration(page);
      await expectSummary(page);
      const [saved] = (await elsewhere("SELECT durationMinutes, TIMESTAMPDIFF(MINUTE, startedAt, UTC_TIMESTAMP()) AS ago FROM Activity WHERE userId = ? ORDER BY createdAt DESC LIMIT 1", [user("wanda").id])) as { durationMinutes: number; ago: number }[];
      expect(saved.durationMinutes).toBeLessThanOrEqual(2);
      expect(saved.ago).toBeLessThanOrEqual(3);
    });
  }

  test("dos pestañas: si se guarda en una, la otra avisa, sale y no lo revive", async ({ context, page }) => {
    await page.goto("/workout/live");
    await addPress(page);
    await page.getByLabel("Repeticiones, serie 1 de Press de Banca", { exact: true }).fill("8");
    await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
    await expect.poll(async () => (await storedLive(page, "blank"))?.draft.exercises[0].sets[0].completed).toBe(true);

    const other = await context.newPage();
    await other.goto("/workout/live");
    await other.getByRole("button", { name: "Terminar", exact: true }).click();
    await other.getByRole("dialog", { name: "¿Terminamos el entrenamiento?" }).getByRole("button", { name: "Guardar 1 serie" }).click();
    await passCelebration(other);
    await expectSummary(other);

    await expect(page.getByText("Ya lo cerraste en otra pestaña.")).toBeVisible();
    await expect(page).toHaveURL(/\/home$/);
    await page.waitForTimeout(1200); // más que la espera del guardado y que el segundo del aviso
    expect(await storedLive(page, "blank")).toBeNull();
    await expect(page.getByTestId("bottom-stack").locator("div[data-live-state]")).toHaveCount(0);
  });

  test("dos pestañas: el aviso de cierre que llega tarde no toca el entrenamiento que se empezó después", async ({ context, page }) => {
    // Retiene en esta pestaña los avisos de borrado hasta `release()`, como hace un teléfono con la pestaña dormida.
    await page.addInitScript(() => {
      const held: StorageEvent[] = [];
      let open = false;
      window.addEventListener("storage", (e) => {
        if (open || e.newValue !== null || !e.key?.startsWith("workout-draft:live:")) return;
        e.stopImmediatePropagation();
        held.push(e);
      }, { capture: true });
      Object.assign(window, { held, release: () => {
        open = true;
        for (const e of held) window.dispatchEvent(new StorageEvent("storage", { key: e.key, oldValue: e.oldValue, newValue: null }));
      } });
    });
    const tick = async (p: Page) => {
      await addPress(p);
      await p.getByLabel("Repeticiones, serie 1 de Press de Banca", { exact: true }).fill("8");
      await p.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
      await expect.poll(async () => (await storedLive(p, "blank"))?.draft.exercises[0].sets[0].completed).toBe(true);
    };
    await page.goto("/workout/live");
    await tick(page);
    const other = await context.newPage();
    await other.goto("/workout/live");
    await other.getByRole("button", { name: "Terminar", exact: true }).click();
    await other.getByRole("dialog", { name: "¿Terminamos el entrenamiento?" }).getByRole("button", { name: "Guardar 1 serie" }).click();
    await passCelebration(other);
    await expectSummary(other);
    await other.goto("/workout/live");
    await tick(other);
    const stored = () => other.evaluate(() => JSON.parse(localStorage.getItem("workout-draft:live:blank") ?? "null")?.draft);
    const before = await stored();

    expect(await page.evaluate(() => (window as unknown as { held: unknown[] }).held.length)).toBeGreaterThan(0);
    await page.evaluate(() => (window as unknown as { release: () => void }).release());
    await expect(page.getByText("Ya lo cerraste en otra pestaña.")).toBeVisible();
    await expect(page).toHaveURL(/\/home$/);
    await other.waitForTimeout(1000);
    expect(await stored()).toEqual(before);
    await expect(other).toHaveURL(/\/workout\/live$/);
    await expect(other.getByText("1 de 3 series", { exact: true })).toBeVisible();

    // Un borrado que ya no es cierto (se descartó y se deshizo): el mismo entrenamiento sigue ahí, y esta pestaña también.
    await other.evaluate(() => window.dispatchEvent(new StorageEvent("storage", { key: "workout-draft:live:blank", newValue: null })));
    await other.waitForTimeout(500);
    await expect(other).toHaveURL(/\/workout\/live$/);
    expect(await stored()).toEqual(before);
  });

  test("con uno en blanco en curso, la única rutina queda apagada en Inicio, en Rutinas y adentro", async ({ page }) => {
    await page.goto("/workout/live");
    await addPress(page);
    await page.getByRole("button", { name: "Serie 1 de Press de Banca hecha" }).click();
    await expect.poll(() => page.evaluate(() => localStorage.getItem("workout-draft:live:blank") !== null)).toBe(true);
    for (const path of ["/home", "/routines", `/routines/${creds().routines.wandaPush}`]) {
      await page.goto(path);
      const start = page.locator("main").getByRole("link", { name: /^(Empezar|Repetir)/ });
      await expect(start).toHaveCount(1);
      await expect(start).toHaveAttribute("aria-disabled", "true");
      await expect(page.locator("main").getByRole("link", { name: /^Seguir/ })).toHaveCount(0);
    }
  });
});
